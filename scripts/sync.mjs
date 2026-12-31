// Bring data/ up to date with the released databases. Needs no access token.
//
//   which databases   metapsyData's data-index.csv
//   which versions    the Zenodo snapshot of docs.metapsy.org (refreshed there
//                     by the maintenance team after a release)
//   the data          data.csv of the release tag on GitHub
//   readable names    databases.json of www.metapsy.org
//
// Released versions never change, so only new ones are downloaded. If anything
// is missing or looks wrong, the script stops and leaves data/ as it was.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseCsv, readData } from "../src/csv.mjs";
import { compareVersions } from "../src/versions.mjs";

const DATA = join(dirname(fileURLToPath(import.meta.url)), "..", "data");
const GITHUB = "https://raw.githubusercontent.com/metapsy-project";
const PARALLEL = 6;

async function get(url, { optional = false } = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (optional && res.status === 404) return null;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (err) {
      if (attempt === 3) throw new Error(`${url}: ${err.message}`);
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

const [indexCsv, snapshot, siteList] = await Promise.all([
  get(`${GITHUB}/metapsyData/master/pkgdown/assets/data/data-index.csv`),
  get("https://docs.metapsy.org/data/zenodo.json").then(JSON.parse),
  get("https://www.metapsy.org/assets/databases/databases.json").then(JSON.parse),
]);
const [head, ...lines] = parseCsv(indexCsv);
const databases = lines.map((l) => Object.fromEntries(head.map((h, i) => [h, l[i]])));
const names = Object.fromEntries(siteList.map((d) => [d.shorthand, `${[d.disorder].flat().join(" & ")}: ${d.title}`]));

const old = existsSync(join(DATA, "index.json")) ? JSON.parse(readFileSync(join(DATA, "index.json"), "utf8")) : [];
const downloads = [];
const index = databases.map(({ shorthand, repo, url, doi }) => ({
  shorthand,
  name: names[shorthand] ?? shorthand,
  documentation: `https://docs.metapsy.org/databases/${url}/`,
  doi,
  versions: snapshot
    // The snapshot also lists drafts, which are not public.
    .filter((r) => r.conceptdoi === doi && r.state === "done" && r.submitted && r.metadata.version)
    .sort((a, b) => compareVersions(b.metadata.version, a.metadata.version))
    .map((r) => {
      const version = r.metadata.version;
      const file = join(DATA, shorthand, `${version}.csv`);
      if (!existsSync(file)) downloads.push({ shorthand, repo, version, file });
      const extra = r.extracted_metadata ?? {};
      const studies = Number.parseInt(extra["metadata/number_studies.txt"], 10);
      const authors = extra["metadata/authors.json"];
      const github = r.metadata.related_identifiers?.find((i) => i.identifier.includes("github.com"))?.identifier;
      return {
        version,
        title: r.title,
        released: r.metadata.publication_date,
        lastSearch: extra["metadata/last_search.txt"]?.trim() || null,
        studies: Number.isNaN(studies) ? null : studies,
        doi: r.doi,
        authors: Array.isArray(authors) ? authors.map((a) => a.name) : [],
        github: github ?? `https://github.com/metapsy-project/${repo}/tree/${version}`,
        zip: `https://zenodo.org/api/records/${r.id}/files/${encodeURIComponent(r.files[0].filename)}/content`,
      };
    }),
}));

const problems = [];
for (const db of index) {
  if (!db.versions.length) problems.push(`${db.shorthand}: no released version in the snapshot`);
  const now = new Set(db.versions.map((v) => v.version));
  if (now.size !== db.versions.length) problems.push(`${db.shorthand}: the same version twice`);
  for (const v of old.find((o) => o.shorthand === db.shorthand)?.versions ?? []) {
    if (!now.has(v.version)) problems.push(`${db.shorthand}: version ${v.version} would disappear`);
  }
}
for (const db of old) if (!index.some((i) => i.shorthand === db.shorthand)) problems.push(`${db.shorthand} would disappear`);

const files = [];
const queue = [...downloads];
await Promise.all(
  Array.from({ length: PARALLEL }, async () => {
    for (let job; (job = queue.shift()); ) {
      const { shorthand, repo, version, file } = job;
      try {
        // Some early releases name the file after the database.
        const text =
          (await get(`${GITHUB}/${repo}/${version}/data.csv`, { optional: true })) ??
          (await get(`${GITHUB}/${repo}/${version}/${shorthand}.csv`));
        const { columns, rows } = readData(text, { clean: true });
        if (!columns.some((c) => c.toLowerCase() === "study") || !rows.length) throw new Error("no `study` column or no rows");
        files.push([file, text]);
      } catch (err) {
        problems.push(`${shorthand} ${version}: ${err.message}`);
      }
    }
  })
);

if (problems.length) {
  console.error(`Nothing written:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
for (const [file, text] of files) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}
mkdirSync(DATA, { recursive: true });
writeFileSync(join(DATA, "index.json"), JSON.stringify(index, null, 1) + "\n");
const total = index.reduce((n, db) => n + db.versions.length, 0);
console.log(`${index.length} databases, ${total} versions, ${files.length} new`);
