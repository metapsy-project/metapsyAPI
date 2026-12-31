import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createApi } from "../src/api.mjs";
import { readData } from "../src/csv.mjs";
import { compareVersions } from "../src/versions.mjs";

const DATA = new URL("../data", import.meta.url).pathname;
const api = createApi(DATA);
const call = (path, init) => api(new Request(`https://api.metapsy.dev${path}`, init));
const json = async (path) => {
  const res = call(path);
  return { status: res.status, body: await res.json() };
};
const index = JSON.parse(readFileSync(join(DATA, "index.json"), "utf8"));

test("reads both decimal marks, missing values and quoted text", () => {
  const csv = '\uFEFF"";"study";".g";"sd";"n";"note";"lr"\r\n"1";"Ö, 2011";"0,53";7.5;12;"a;b ""c""\r\nd";Inf\r\n"2";"B";NA;"8,1";;NA;1.5\r\n';
  const { columns, rows } = readData(csv, { clean: true });
  assert.deepEqual(columns, ["study", ".g", "sd", "n", "note", "lr"]);
  assert.deepEqual(rows, [
    ["Ö, 2011", 0.53, 7.5, 12, 'a;b "c"\nd', null],
    ["B", null, 8.1, null, null, 1.5],
  ]);
});

test("a column with any non-number stays text, unchanged", () => {
  const { rows } = readData("study;w\nA;6 to 8\nB;7,5\n", { clean: true });
  assert.deepEqual(rows, [["A", "6 to 8"], ["B", "7,5"]]);
});

test("files without a row-number column keep `study`", () => {
  assert.deepEqual(readData("study;x\nA;1\n", { clean: false }).columns, ["study", "x"]);
});

test("versions are ordered by number", () => {
  assert.deepEqual(["22.5", "22.10", "22.5-1", "24.0.0"].sort(compareVersions), ["22.5", "22.5-1", "22.10", "24.0.0"]);
});

test("every version of every database is served by v1 and v2", async () => {
  for (const db of index) {
    for (const { version } of db.versions) {
      for (const v of ["v1", "v2"]) {
        const { status, body } = await json(`/${v}/get_data?shorthand=${db.shorthand}&version=${version}`);
        assert.equal(status, 200, `${v} ${db.shorthand} ${version}`);
        assert.ok(body.data.length > 0);
        assert.ok(body.data.some((r) => r.study ?? r.Study), `no study names: ${v} ${db.shorthand} ${version}`);
        assert.ok(JSON.stringify(body).length < 5_500_000, "too large for a Netlify function");
      }
    }
  }
});

test("latest is the highest version, and the default", async () => {
  const a = await json("/v2/get_data?shorthand=ocd-psyctr");
  const b = await json("/v2/get_data?shorthand=ocd-psyctr&version=latest");
  assert.deepEqual(a, b);
  assert.equal(a.body.metadata.version, index.find((d) => d.shorthand === "ocd-psyctr").versions[0].version);
});

test("unpublished drafts are not listed", () => {
  assert.ok(!index.find((d) => d.shorthand === "gambling-psyctr").versions.some((v) => v.version === "23.0.4"));
});

test("v2 filters, selects columns and returns CSV", async () => {
  const q = "/v2/get_data?shorthand=depression-psyctr&version=24.0.2";
  const all = (await json(q)).body;
  const cbt = (await json(`${q}&condition_arm1=cbt&condition_arm2=wl&condition_arm2=CAU&columns=study,condition_arm2,.g`)).body;
  const expected = all.data.filter((r) => r.condition_arm1 === "cbt" && ["wl", "cau"].includes(r.condition_arm2));
  assert.ok(expected.length > 0 && expected.length < all.data.length);
  assert.equal(cbt.metadata.rows, expected.length);
  assert.equal(cbt.metadata.rows_total, all.data.length);
  assert.deepEqual(cbt.data, expected.map((r) => ({ study: r.study, condition_arm2: r.condition_arm2, ".g": r[".g"] })));
  assert.ok(cbt.data.every((r) => r[".g"] === null || typeof r[".g"] === "number"));
  const res = call(`${q}&format=csv&columns=study,.g`);
  assert.match(res.headers.get("content-type"), /text\/csv/);
  assert.equal((await res.text()).split("\r\n")[0], "study,.g");
});

test("wrong input gets a clear answer, never a 500", async () => {
  const cases = {
    "/v1/get_data": 400,
    "/v2/get_data?shorthand=nope": 404,
    "/v1/get_data?shorthand=ocd-psyctr&version=9.9": 404,
    "/v1/get_data?shorthand=../../etc&version=../passwd": 404,
    "/v2/get_data?shorthand=ocd-psyctr&nope=1": 400,
    "/v2/get_data?shorthand=ocd-psyctr&format=xml": 400,
    "/v2/constructor": 404,
    "/v3/list_data": 404,
  };
  for (const [path, status] of Object.entries(cases)) {
    const res = await json(path);
    assert.equal(res.status, status, path);
    assert.ok(res.body.error, path);
  }
  assert.equal(call("/v2/list_data", { method: "POST" }).status, 405);
  assert.equal(call("/v2/list_data", { method: "OPTIONS" }).status, 204);
  assert.equal(call("/v1/__docs__/").status, 302);
});
