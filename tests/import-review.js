// Developer script (not part of the app): read an instructor's filled-in review sheet and record the result.
//   node tests/import-review.js <filled-in question-review.csv, lesson-review.csv, drugcard-review.csv or visual-review.csv> [--date YYYY-MM-DD] [--root <folder>] [--dry-run]
//
// The CSV is review/question-review.csv (or review/lesson-review.csv or review/drugcard-review.csv: quick lessons in data/lessons/ and drug cards in data/drug-classes.json and visuals in data/visuals.json work exactly the same way, by id) with the "reviewer verdict" column filled in (OK, FIX or REMOVE) and, if wanted, the "comments" column.
//   OK      -> the question gets  reviewed: {verdict: "OK", date}  (the app then shows "Reviewed ✓")
//   FIX     -> nothing is changed in the question; it is listed in the report with the comment, so that you can act on it
//   REMOVE  -> the same
//   blank   -> not reviewed yet, nothing happens
// A question that already had reviewed OK and now comes back FIX or REMOVE loses its reviewed label (it is no longer "OK"); the report says so.
// This script NEVER changes a question's (or lesson's) id, stem, options, key or any other field: it only adds or removes `reviewed`, and it checks that
// before it writes anything. Rows it cannot use (no id, unknown id, unknown verdict, broken row, conflicting duplicates) are listed, not guessed.
// After an import: node tests/export-review-sheet.js (the sheet shows each question's reviewed state), node tests/stamp-sw.js (data changed), then test and commit.
const fs = require("fs"), path = require("path");
const { parseCsv } = require("./csv.js");

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/* every question in a data folder, by id: {q, file, label} */
function loadQuestions(root) {
  const files = [], map = {};
  const add = (rel, list, key) => list.forEach(q => { if (map[q.id]) throw new Error(`question id ${q.id} is used twice in the data`); map[q.id] = { q, file: rel }; });
  fs.readdirSync(path.join(root, "data/questions")).filter(f => f.endsWith(".json")).sort().forEach(f => { const rel = "data/questions/" + f, raw = JSON.parse(fs.readFileSync(path.join(root, rel), "utf8")); files.push({ rel, raw }); add(rel, raw.questions); });
  const legacy = JSON.parse(fs.readFileSync(path.join(root, "data/questions.json"), "utf8")); files.push({ rel: "data/questions.json", raw: legacy }); add("data/questions.json", legacy.questions);
  const cs = JSON.parse(fs.readFileSync(path.join(root, "data/casestudies.json"), "utf8")); files.push({ rel: "data/casestudies.json", raw: cs }); add("data/casestudies.json", cs.caseStudies.flatMap(c => c.questions));
  // the quick lessons (data/lessons/<category>.json): same verdict columns, ids start with "les-" and never clash with a question id
  const ld = path.join(root, "data/lessons");
  if (fs.existsSync(ld)) fs.readdirSync(ld).filter(f => f.endsWith(".json")).sort().forEach(f => { const rel = "data/lessons/" + f, raw = JSON.parse(fs.readFileSync(path.join(root, rel), "utf8")); files.push({ rel, raw }); add(rel, raw.lessons); });
  // the drug cards (data/drug-classes.json): same verdict columns, ids start with "dc-"
  if (fs.existsSync(path.join(root, "data/drug-classes.json"))) { const rel = "data/drug-classes.json", raw = JSON.parse(fs.readFileSync(path.join(root, rel), "utf8")); files.push({ rel, raw }); add(rel, raw.cards); }
  // the visuals (data/visuals.json): same verdict columns, ids start with "vz-"
  if (fs.existsSync(path.join(root, "data/visuals.json"))) { const rel = "data/visuals.json", raw = JSON.parse(fs.readFileSync(path.join(root, rel), "utf8")); files.push({ rel, raw }); add(rel, raw.visuals); }
  return { files, map };
}
function names(root) {
  const syl = JSON.parse(fs.readFileSync(path.join(root, "data/syllabus.json"), "utf8")), cat = {}, topic = {};
  syl.categories.forEach(c => { cat[c.id] = c.name; c.topics.forEach(t => { topic[t.id] = t.name; }); });
  return { cat, topic };
}

/* opts: {csv: text, root, date, dryRun}. Returns what happened (and writes the data files unless dryRun). */
function importReview(opts) {
  const root = opts.root || path.join(__dirname, ".."), date = opts.date || today();
  const res = { ok: [], fix: [], remove: [], cleared: [], unchanged: [], blank: 0, malformed: [], unknown: [], conflicts: [], fatal: null, written: [] };
  const { rows, errors } = parseCsv(opts.csv);
  errors.forEach(e => res.malformed.push({ row: "-", why: e }));
  const header = (rows[0] || []).map(h => h.trim().toLowerCase());
  const col = (...names) => names.map(n => header.indexOf(n)).find(i => i >= 0);
  const cId = col("id"), cVerdict = col("reviewer verdict", "verdict"), cComment = col("comments", "comment");
  if (cId === undefined || cVerdict === undefined) { res.fatal = 'the first row must contain the columns "id" and "reviewer verdict" (and "comments")'; return res; }
  const { files, map } = loadQuestions(root), nm = names(root);
  const before = JSON.stringify(Object.fromEntries(Object.entries(map).map(([id, o]) => [id, withoutReviewed(o.q)])));
  const describe = q => { if (/^dc-/.test(q.id)) return `Drug cards › ${q.name}`; if (/^vz-/.test(q.id)) return `Visuals › ${q.title}`; const cat = q.categoryId || (q.topic || "").split("--")[0], topic = q.topicId || q.topic; return `${nm.cat[cat] || cat} › ${nm.topic[topic] || topic}`; };
  const seen = {}; // id -> {verdict, comment, row}
  rows.slice(1).forEach((r, n) => {
    const rowNo = n + 2;
    if (r.length === 1 && r[0].trim() === "") return; // an empty line
    if (r.length < header.length) { res.malformed.push({ row: rowNo, why: `the row has ${r.length} cells, the sheet has ${header.length} columns (a broken quote or a deleted column?)`, id: (r[cId] || "").trim() }); return; }
    const id = (r[cId] || "").trim(), raw = (r[cVerdict] || "").trim(), verdict = raw.toUpperCase(), comment = cComment === undefined ? "" : (r[cComment] || "").trim();
    if (!id) { res.malformed.push({ row: rowNo, why: "no question id" }); return; }
    if (!raw) { res.blank++; return; }
    if (!["OK", "FIX", "REMOVE"].includes(verdict)) { res.malformed.push({ row: rowNo, id, why: `unknown verdict "${raw}" (use OK, FIX or REMOVE)` }); return; }
    if (!map[id]) { res.unknown.push({ row: rowNo, id, verdict, comment }); return; }
    if (seen[id]) {
      if (seen[id].verdict !== verdict) { res.conflicts.push({ id, rows: [seen[id].row, rowNo], verdicts: [seen[id].verdict, verdict] }); seen[id].conflict = true; }
      else if (comment && !seen[id].comment.includes(comment)) seen[id].comment = [seen[id].comment, comment].filter(Boolean).join(" / ");
      return;
    }
    seen[id] = { verdict, comment, row: rowNo };
  });
  Object.entries(seen).forEach(([id, v]) => {
    if (v.conflict) return; // two different verdicts for one question: not guessed, nothing is changed
    const o = map[id], q = o.q, info = { id, where: describe(q), comment: v.comment, file: o.file };
    if (v.verdict === "OK") {
      if (q.reviewed && q.reviewed.verdict === "OK" && q.reviewed.date === date) res.unchanged.push(info); else { q.reviewed = { verdict: "OK", date }; res.ok.push(info); }
    } else {
      if (q.reviewed) { delete q.reviewed; res.cleared.push(info); }
      (v.verdict === "FIX" ? res.fix : res.remove).push(info);
    }
  });
  // the safeguard: nothing but `reviewed` may differ from what was read
  const after = JSON.stringify(Object.fromEntries(Object.entries(map).map(([id, o]) => [id, withoutReviewed(o.q)])));
  if (after !== before) { res.fatal = "internal check failed: a field other than `reviewed` would change. Nothing was written."; return res; }
  const touched = new Set([...res.ok, ...res.cleared].map(x => x.file));
  files.filter(f => touched.has(f.rel)).forEach(f => {
    const orig = fs.readFileSync(path.join(root, f.rel), "utf8");
    // the data files are written as JSON with 1 space of indent; the same text is written back, so only the `reviewed` lines differ
    const prev = JSON.stringify(JSON.parse(orig), null, 1) + "\n";
    if (prev !== orig) { res.fatal = `${f.rel} is not in the usual JSON layout, so it was not changed. Nothing was written.`; return; }
    if (!opts.dryRun) fs.writeFileSync(path.join(root, f.rel), JSON.stringify(f.raw, null, 1) + "\n");
    res.written.push(f.rel);
  });
  return res;
}
const withoutReviewed = q => { const c = Object.assign({}, q); delete c.reviewed; return c; };

function report(res, opts = {}) {
  const L = [], list = (title, items, fmt) => { if (items.length) { const [name, ...rest] = title.split(": "); L.push("", `${name} (${items.length})${rest.length ? ": " + rest.join(": ") : ""}`); items.forEach(i => L.push(fmt(i))); } };
  L.push(`Review import${opts.dryRun ? " (dry run: nothing written)" : ""}`);
  if (res.fatal) { L.push("", "STOPPED: " + res.fatal); return L.join("\n"); }
  L.push(`  marked Reviewed ✓ (OK): ${res.ok.length}   already up to date: ${res.unchanged.length}   FIX: ${res.fix.length}   REMOVE: ${res.remove.length}   blank (not reviewed yet): ${res.blank}`);
  L.push(`  rows that could not be used: ${res.malformed.length + res.unknown.length + res.conflicts.length}`);
  const item = i => `  - ${i.id}  [${i.where}]${i.comment ? "\n      " + i.comment.replace(/\s*\n\s*/g, " ") : "\n      (no comment)"}`;
  list("FIX: needs a change, nothing was changed by this script", res.fix, item);
  list("REMOVE: the reviewer suggests removing the question, nothing was removed", res.remove, item);
  list("Reviewed ✓ label removed: the new verdict is not OK", res.cleared, i => `  - ${i.id}  [${i.where}]`);
  list("Invalid rows: skipped", res.malformed, m => `  - row ${m.row}${m.id ? " (" + m.id + ")" : ""}: ${m.why}`);
  list("Unknown ids: not in the data, skipped", res.unknown, u => `  - row ${u.row}: ${u.id} (${u.verdict})`);
  list("Conflicting verdicts: nothing changed for these", res.conflicts, c => `  - ${c.id}: ${c.verdicts.join(" vs ")} (rows ${c.rows.join(" and ")})`);
  if (res.written.length) L.push("", "Files updated: " + res.written.join(", "), "Next: node tests/export-review-sheet.js, node tests/stamp-sw.js, node tests/check-data.js, then commit.");
  else if (!opts.dryRun) L.push("", "No question data changed.");
  return L.join("\n");
}

module.exports = { importReview, report };

if (require.main === module) {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run"); if (dryRun) args.splice(args.indexOf("--dry-run"), 1);
  const val = n => { const i = args.indexOf(n); if (i < 0) return undefined; const v = args[i + 1]; args.splice(i, 2); return v; };
  const date = val("--date"), root = val("--root"), file = args[0];
  if (!file) { console.error("Usage: node tests/import-review.js <filled-in question-review.csv> [--date YYYY-MM-DD] [--root <folder>] [--dry-run]"); process.exit(2); }
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) { console.error("--date must look like 2026-12-13"); process.exit(2); }
  let csv; try { csv = fs.readFileSync(file, "utf8"); } catch (e) { console.error("Cannot read " + file + ": " + e.message); process.exit(2); }
  const res = importReview({ csv, root: root ? path.resolve(root) : undefined, date, dryRun });
  console.log(report(res, { dryRun }));
  process.exit(res.fatal ? 1 : 0);
}
