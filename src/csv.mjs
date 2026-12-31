// Read a Metapsy data.csv: semicolon-separated (a few releases use commas),
// optional byte order mark, optional unnamed column with row numbers.

/** Split CSV text into rows of strings. */
export function parseCsv(text) {
  text = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const header = text.slice(0, text.search(/\n|$/));
  const sep = header.includes(";") ? ";" : ",";
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === sep) {
      row.push(cell);
      cell = "";
    } else if (c === "\n") {
      row.push(cell);
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) rows.push([...row, cell]);
  return rows;
}

/** Column names as R's read.csv() makes them: valid and unique. */
export function columnNames(header) {
  const seen = new Set();
  return header.map((name) => {
    let base = name.replace(/[^\p{L}\p{N}._]/gu, ".");
    if (!/^(\p{L}|\.(?!\p{N}))/u.test(base)) base = `X${base}`;
    let unique = base;
    for (let i = 1; seen.has(unique); i++) unique = `${base}.${i}`;
    seen.add(unique);
    return unique;
  });
}

// Infinite values count as numbers but have no place in JSON: they become null.
const NOT_FINITE = /^\s*([-+]?Inf|NaN)\s*$/;
const DOT = /^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?\s*$/;
const DOT_OR_COMMA = /^\s*[-+]?(\d+[.,]?\d*|[.,]\d+)([eE][-+]?\d+)?\s*$/;
const LOGICAL = { T: true, TRUE: true, true: true, True: true, F: false, FALSE: false, false: false, False: false };

// Identifiers and free text that can look like numbers; also kept as text by
// metapsyData::getData().
const TEXT = new Set([
  "study", ".id", "multi_arm1", "multi_arm2", "dose_arm1", "dose_arm2",
  "study_time_point", "doi", "registration_number",
]);

/**
 * Give one column its type. A column is numeric only if every value in it is a
 * number; otherwise all values stay as they are in the file. Missing values
 * (NA, and empty cells in numeric columns) become null.
 *
 * `clean = false` types columns like R's read.csv(sep = ";"), which v1 is
 * committed to: numbers written with a decimal comma stay text.
 */
export function typeColumn(name, cells, clean) {
  const missing = (v) => v === "NA" || v.trim() === "";
  const text = clean && TEXT.has(name);
  const present = cells.filter((v) => !missing(v));
  if (!text && present.every((v) => Object.hasOwn(LOGICAL, v))) return cells.map((v) => (missing(v) ? null : LOGICAL[v]));
  const number = clean ? DOT_OR_COMMA : DOT;
  if (!text && present.every((v) => number.test(v) || NOT_FINITE.test(v))) {
    return cells.map((v) => (missing(v) || NOT_FINITE.test(v) ? null : Number(v.replace(",", "."))));
  }
  return cells.map((v) => (v === "NA" ? null : v));
}

/** data.csv as { columns, rows }, rows being arrays in the order of `columns`. */
export function readData(text, { clean }) {
  const [header, ...body] = parseCsv(text);
  const names = columnNames(header);
  // The unnamed column holds R's row numbers. Files without it start with
  // `study`, so the first column must not be dropped blindly.
  const keep = names.map((_, i) => i).filter((i) => header[i].trim() !== "");
  const columns = keep.map((i) => names[i]);
  const typed = keep.map((i) => typeColumn(names[i], body.map((r) => r[i] ?? "NA"), clean));
  return { columns, rows: body.map((_, r) => typed.map((col) => col[r])) };
}

const quote = (v) => {
  if (v === null) return "";
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = ({ columns, rows }) =>
  [columns, ...rows].map((r) => r.map(quote).join(",")).join("\r\n") + "\r\n";
