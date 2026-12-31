// The Metapsy API as a plain function: Request in, Response out. It only reads
// the files in data/, so a request cannot fail because another service is down.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readData, toCsv } from "./csv.mjs";

const DOCS = "https://docs.metapsy.org/r-packages/api/";
const LICENSE = { id: "ODC-By-1.0", url: "https://opendatacommons.org/licenses/by/1-0/" };
const RESERVED = new Set(["shorthand", "version", "format", "columns"]);

const HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "X-Content-Type-Options": "nosniff",
};
// Browsers and scripts may reuse an answer for an hour. Netlify's network keeps
// it until the next deploy, so repeated requests do not run the function.
const CACHE = {
  "Cache-Control": "public, max-age=3600",
  "Netlify-CDN-Cache-Control": "public, durable, s-maxage=31536000",
  "Netlify-Vary": "query",
};

class ApiError extends Error {
  constructor(status, message, details = {}) {
    super(message);
    Object.assign(this, { status, details });
  }
}

const send = (body, { status = 200, type = "application/json", headers = {} } = {}) =>
  new Response(type === "application/json" ? JSON.stringify(body) : body, {
    status,
    headers: { ...HEADERS, "Content-Type": `${type}; charset=utf-8`, ...headers },
  });

export function createApi(dataDir) {
  const index = JSON.parse(readFileSync(join(dataDir, "index.json"), "utf8"));

  function find(params) {
    const shorthand = params.get("shorthand")?.trim();
    const available = index.map((d) => d.shorthand);
    if (!shorthand) throw new ApiError(400, "The parameter `shorthand` is missing.", { available });
    const db = index.find((d) => d.shorthand === shorthand);
    if (!db) throw new ApiError(404, `There is no database with the shorthand '${shorthand}'.`, { available });
    const wanted = params.get("version")?.trim() || "latest";
    const release = wanted === "latest" ? db.versions[0] : db.versions.find((v) => v.version === wanted);
    if (!release) {
      throw new ApiError(404, `The database '${shorthand}' has no version '${wanted}'.`, {
        available: db.versions.map((v) => v.version),
      });
    }
    return { db, release };
  }
  const load = (db, release, clean) =>
    readData(readFileSync(join(dataDir, db.shorthand, `${release.version}.csv`), "utf8"), { clean });

  /* ---- v1: the format of the first API, kept for existing scripts --------- */

  const v1 = {
    list_data: () => index.map((d) => ({ shorthand: d.shorthand, url: d.documentation.replace(/^https:\/\/|\/$/g, "") })),
    get_data(params) {
      const { db, release } = find(params);
      const { columns, rows } = load(db, release, false);
      return {
        // Missing values are left out, every metadata field is a list.
        data: rows.map((r) => Object.fromEntries(columns.map((c, i) => [c, r[i]]).filter(([, v]) => v !== null))),
        metadata: {
          title: [release.title],
          version: [release.version],
          "last.updated": [release.released],
          "last.search": [release.lastSearch],
          "database.doi": [db.doi],
          "version.doi": [release.doi],
          "repository.download.url": [release.zip],
          "github.repo.url": [release.github],
          "documentation.url": [db.documentation],
          license: [LICENSE.id],
        },
      };
    },
  };

  /* ---- v2 ----------------------------------------------------------------- */

  const describe = (db, r) => ({
    shorthand: db.shorthand,
    name: db.name,
    version: r.version,
    released: r.released,
    last_search: r.lastSearch,
    studies: r.studies,
    authors: r.authors,
    database_doi: db.doi,
    version_doi: r.doi,
    license: LICENSE.id,
    license_url: LICENSE.url,
    documentation_url: db.documentation,
    github_url: r.github,
    download_url: r.zip,
  });

  function filter({ columns, rows }, params) {
    const at = (name) => {
      const i = columns.indexOf(name);
      if (i < 0) throw new ApiError(400, `This database version has no column '${name}'.`, { available: columns });
      return i;
    };
    for (const name of new Set(params.keys())) {
      if (RESERVED.has(name)) continue;
      const i = at(name);
      const wanted = new Set(params.getAll(name).map((v) => v.trim().toLowerCase()));
      rows = rows.filter((r) => wanted.has(String(r[i] ?? "NA").trim().toLowerCase()));
    }
    const names = params.get("columns")?.split(",").map((c) => c.trim()).filter(Boolean);
    if (names?.length) {
      const keep = names.map(at);
      return { columns: names, rows: rows.map((r) => keep.map((i) => r[i])) };
    }
    return { columns, rows };
  }

  const v2 = {
    list_data: () => index.map((d) => ({ ...describe(d, d.versions[0]), versions: d.versions.map((v) => v.version) })),
    get_data(params) {
      const format = params.get("format")?.toLowerCase() || "json";
      if (!["json", "csv"].includes(format)) throw new ApiError(400, "`format` must be 'json' or 'csv'.");
      const { db, release } = find(params);
      const all = load(db, release, true);
      const table = filter(all, params);
      if (format === "csv") {
        return send(toCsv(table), {
          type: "text/csv",
          headers: { ...CACHE, "Content-Disposition": `attachment; filename="${db.shorthand}-${release.version}.csv"` },
        });
      }
      return {
        metadata: { ...describe(db, release), rows: table.rows.length, rows_total: all.rows.length },
        data: table.rows.map((r) => Object.fromEntries(table.columns.map((c, i) => [c, r[i]]))),
      };
    },
  };

  return function handle(request) {
    const { pathname, searchParams } = new URL(request.url);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: { ...HEADERS, "Access-Control-Allow-Methods": "GET, HEAD", "Access-Control-Allow-Headers": "*" } });
    }
    try {
      if (!["GET", "HEAD"].includes(request.method)) throw new ApiError(405, "Only GET requests are supported.");
      const [, version, endpoint, ...rest] = pathname.replace(/\/+$/, "").split("/");
      if (!version || !endpoint || endpoint === "__docs__") {
        return new Response(null, { status: 302, headers: { ...HEADERS, Location: DOCS } });
      }
      const api = { v1, v2 }[version];
      if (!api || rest.length || !Object.hasOwn(api, endpoint)) {
        throw new ApiError(404, `There is no '${pathname}'. Use /v2/list_data or /v2/get_data.`, { documentation: DOCS });
      }
      const result = api[endpoint](searchParams);
      return result instanceof Response ? result : send(result, { headers: CACHE });
    } catch (err) {
      if (err instanceof ApiError) return send({ error: err.message, ...err.details }, { status: err.status });
      console.error(err);
      return send({ error: "Internal error. Please report it: https://www.metapsy.org/contact" }, { status: 500 });
    }
  };
}
