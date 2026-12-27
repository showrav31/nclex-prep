// Tests for tests/import-review.js and tests/csv.js, on a throwaway copy of the question data (the real data is never touched).
//   node tests/test-import-review.js
const fs = require("fs"), os = require("os"), path = require("path"), cp = require("child_process"), crypto = require("crypto");
const { importReview, report } = require("./import-review.js");
const { parseCsv } = require("./csv.js");
const realRoot = path.join(__dirname, "..");
let failed = 0;
const check = (ok, msg) => { console.log((ok ? "✔ " : "✘ ") + msg); if (!ok) failed++; };
const hashDir = () => { const h = crypto.createHash("sha1"); ["data/questions.json", "data/casestudies.json", "data/syllabus.json", "data/drug-classes.json", "data/visuals.json", ...fs.readdirSync(path.join(realRoot, "data/questions")).map(f => "data/questions/" + f), ...fs.readdirSync(path.join(realRoot, "data/lessons")).map(f => "data/lessons/" + f)].forEach(f => h.update(fs.readFileSync(path.join(realRoot, f)))); return h.digest("hex"); };
const realBefore = hashDir();

// ---- the CSV reader
{
  const t = parseCsv('﻿id,comments\r\nq1,"a, b ""c""\nline two"\r\nq2,plain\r\n\r\nq3,\r\n');
  check(JSON.stringify(t.rows) === JSON.stringify([["id", "comments"], ["q1", 'a, b "c"\nline two'], ["q2", "plain"], [""], ["q3", ""]]) && t.errors.length === 0, "the CSV reader handles a byte order mark, CRLF, quoted commas, doubled quotes, line breaks inside a cell, empty lines and empty cells");
  check(parseCsv('a,"never closed\nb').errors.length === 1, "a quote that is never closed is reported");
  check(JSON.stringify(parseCsv("a,b\n1,2").rows) === JSON.stringify([["a", "b"], ["1", "2"]]), "LF line ends and no final newline work");
}

// ---- a throwaway copy of the data
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nclex-ir-"));
fs.mkdirSync(path.join(tmp, "data/questions"), { recursive: true }); fs.mkdirSync(path.join(tmp, "data/lessons"), { recursive: true });
["data/questions.json", "data/casestudies.json", "data/syllabus.json", "data/drug-classes.json", "data/visuals.json", ...fs.readdirSync(path.join(realRoot, "data/questions")).map(f => "data/questions/" + f), ...fs.readdirSync(path.join(realRoot, "data/lessons")).map(f => "data/lessons/" + f)].forEach(f => fs.copyFileSync(path.join(realRoot, f), path.join(tmp, f)));
const read = f => JSON.parse(fs.readFileSync(path.join(tmp, f), "utf8"));
const moc = read("data/questions/management-of-care.json"), pharm = read("data/questions/pharmacological-parenteral.json"), legacy = read("data/questions.json"), cases = read("data/casestudies.json");
const ID = { ok1: moc.questions[0].id, ok2: pharm.questions[3].id, okLegacy: legacy.questions[2].id, okCase: cases.caseStudies[2].questions[4].id, fix: moc.questions[5].id, remove: pharm.questions[6].id, blank: moc.questions[8].id, maybe: moc.questions[9].id,
  dup: pharm.questions[10].id, conflict: moc.questions[11].id, short: moc.questions[12].id, wasOk: pharm.questions[13].id, sameOk: moc.questions[14].id };
// two questions that were reviewed before
moc.questions[14].reviewed = { verdict: "OK", date: "2026-12-13" }; pharm.questions[13].reviewed = { verdict: "OK", date: "2026-11-01" };
fs.writeFileSync(path.join(tmp, "data/questions/management-of-care.json"), JSON.stringify(moc, null, 1) + "\n"); fs.writeFileSync(path.join(tmp, "data/questions/pharmacological-parenteral.json"), JSON.stringify(pharm, null, 1) + "\n");
const snapshot = () => { const m = {}; const add = list => list.forEach(q => { const c = Object.assign({}, q); delete c.reviewed; m[q.id] = JSON.stringify(c); }); fs.readdirSync(path.join(tmp, "data/questions")).forEach(f => add(read("data/questions/" + f).questions)); add(read("data/questions.json").questions); read("data/casestudies.json").caseStudies.forEach(c => add(c.questions)); return m; };
const reviewedOf = id => { let r; const look = list => list.forEach(q => { if (q.id === id) r = q.reviewed; }); fs.readdirSync(path.join(tmp, "data/questions")).forEach(f => look(read("data/questions/" + f).questions)); look(read("data/questions.json").questions); read("data/casestudies.json").caseStudies.forEach(c => look(c.questions)); return r; };
const before = snapshot(), filesBefore = {}; fs.readdirSync(path.join(tmp, "data/questions")).forEach(f => { filesBefore[f] = fs.readFileSync(path.join(tmp, "data/questions", f), "utf8"); });

const q = s => '"' + s.replace(/"/g, '""') + '"';
const HEAD = '"id","category","topic","type","stem","options","key","why each choice","rationale","needs review","reason","reviewed","reviewer verdict","comments"';
const row = (id, verdict, comment) => [q(id), q("Cat"), q("Topic"), q("mcq"), q("A stem, with a comma"), q("A. x"), q("A"), q("why"), q("rat"), q(""), q(""), q(""), q(verdict), q(comment)].join(",");
const CSV = "﻿" + [HEAD,
  row(ID.ok1, "OK", ""), row(ID.ok2, "ok", "fine"), row(ID.okLegacy, " OK ", ""), row(ID.okCase, "OK", "good case"),
  row(ID.fix, "FIX", 'The key is wrong, see "rationale".\nSecond line, with a comma'), row(ID.remove, "remove", "Not in Canadian practice"),
  row(ID.blank, "", ""), row(ID.maybe, "MAYBE", "unsure"), row("", "OK", "no id"), row("q-does-not-exist", "OK", ""),
  row(ID.dup, "OK", "first"), row(ID.dup, "OK", "second"), row(ID.conflict, "OK", ""), row(ID.conflict, "FIX", "changed my mind"),
  [q(ID.short), q("Cat"), q("Topic")].join(","), row(ID.wasOk, "FIX", "no longer right"), row(ID.sameOk, "OK", "")].join("\r\n") + "\r\n";

// ---- a dry run changes nothing
const dry = importReview({ csv: CSV, root: tmp, date: "2026-12-13", dryRun: true });
check(!dry.fatal && JSON.stringify(Object.keys(filesBefore).map(f => fs.readFileSync(path.join(tmp, "data/questions", f), "utf8"))) === JSON.stringify(Object.values(filesBefore)) && reviewedOf(ID.ok1) === undefined, "a dry run writes nothing");

// ---- the real run
const res = importReview({ csv: CSV, root: tmp, date: "2026-12-13" });
check(!res.fatal, "the import runs without a fatal error");
const okIds = [ID.ok1, ID.ok2, ID.okLegacy, ID.okCase, ID.dup];
check(okIds.every(id => JSON.stringify(reviewedOf(id)) === JSON.stringify({ verdict: "OK", date: "2026-12-13" })), "OK rows get reviewed: {verdict: OK, date}, in the new bank format, the older format and the case studies (" + okIds.length + " questions; ' ok ' and 'ok' are accepted)");
check(res.ok.length === 5 && res.unchanged.length === 1 && reviewedOf(ID.sameOk).date === "2026-12-13", "a question that already had the same OK is reported as up to date");
check([ID.fix, ID.remove, ID.maybe, ID.blank, ID.short, ID.conflict].every(id => reviewedOf(id) === undefined), "FIX, REMOVE, blank, unknown-verdict, broken and conflicting rows add no reviewed label");
check(reviewedOf(ID.wasOk) === undefined && res.cleared.length === 1 && res.cleared[0].id === ID.wasOk, "a question that was reviewed OK and now comes back FIX loses its label, and the report says so");
const after = snapshot();
check(Object.keys(before).length === Object.keys(after).length && Object.keys(before).every(id => before[id] === after[id]), `no question's id, stem, options, key or any other field changed (${Object.keys(after).length} questions compared)`);
// the files differ only by the reviewed lines
const strip = text => { const o = JSON.parse(text); const clean = v => { if (Array.isArray(v)) v.forEach(clean); else if (v && typeof v === "object") { delete v.reviewed; Object.values(v).forEach(clean); } }; clean(o); return JSON.stringify(o, null, 1) + "\n"; };
check(Object.keys(filesBefore).every(f => strip(fs.readFileSync(path.join(tmp, "data/questions", f), "utf8")) === strip(filesBefore[f])), "every data file is otherwise identical to before (same layout, only `reviewed` added or removed)");
check(res.fix.length === 2 && res.remove.length === 1 && res.fix.some(x => x.id === ID.fix && x.comment.includes('"rationale"') && x.comment.includes("Second line, with a comma")) && res.remove[0].comment === "Not in Canadian practice", "FIX and REMOVE items are listed with their comments (quotes, commas and line breaks kept)");
check(res.malformed.length === 3 && res.malformed.some(m => /unknown verdict "MAYBE"/.test(m.why)) && res.malformed.some(m => /no question id/.test(m.why)) && res.malformed.some(m => /has 3 cells/.test(m.why)), "malformed rows are listed, not guessed: an unknown verdict, a missing id and a row that is too short");
check(res.unknown.length === 1 && res.unknown[0].id === "q-does-not-exist" && res.conflicts.length === 1 && res.conflicts[0].id === ID.conflict && res.blank === 1, "an unknown id, conflicting verdicts for one question, and a blank verdict are each handled separately");
const text = report(res);
check(text.includes("FIX (2)") && text.includes("REMOVE") && text.includes(ID.fix) && text.includes("The key is wrong") && text.includes("Not in Canadian practice") && text.includes("row 9") && text.includes("q-does-not-exist") && text.includes("Next: node tests/export-review-sheet.js"), "the printed report lists every FIX and REMOVE item with its comment, the skipped rows with their row numbers, and the next steps");
// idempotent
const again = importReview({ csv: CSV, root: tmp, date: "2026-12-13" });
check(again.ok.length === 0 && again.cleared.length === 0 && again.written.length === 0 && JSON.stringify(snapshot()) === JSON.stringify(after), "running the same import again changes nothing");
// bad sheets
check(!!importReview({ csv: '"id","comments"\r\n"x","y"\r\n', root: tmp }).fatal, 'a sheet without a "reviewer verdict" column stops with a clear message');
check(!!importReview({ csv: "", root: tmp }).fatal, "an empty file stops with a clear message");
// a verdict column in a different order and without the optional columns still works
const slim = importReview({ csv: `comments,Reviewer Verdict,ID\n"hm",OK,${ID.blank}\n`, root: tmp, date: "2026-12-14" });
check(slim.ok.length === 1 && reviewedOf(ID.blank).date === "2026-12-14", "columns are found by name (any order, any capitals)");

// ---- the command line
const run = (args) => cp.spawnSync("node", [path.join(__dirname, "import-review.js"), ...args], { encoding: "utf8" });
const csvFile = path.join(tmp, "filled.csv"); fs.writeFileSync(csvFile, CSV);
const out = run([csvFile, "--root", tmp, "--date", "2026-12-15", "--dry-run"]);
check(out.status === 0 && out.stdout.includes("dry run") && out.stdout.includes("FIX (2)"), "command line: --dry-run prints the report and exits 0");
check(run([]).status === 2 && run([path.join(tmp, "nope.csv")]).status === 2 && run([csvFile, "--date", "tomorrow"]).status === 2, "command line: a missing file name, an unreadable file and a bad date exit with 2");
fs.writeFileSync(csvFile, '"id","x"\n"a","b"\n'); check(run([csvFile, "--root", tmp]).status === 1, "command line: a sheet without the verdict column exits with 1");

// ---- quick lessons: the same columns, read by lesson id; only `reviewed` is written
{
  const lf = "data/lessons/management-of-care.json", lessons = read(lf).lessons, L = { a: lessons[0].id, b: lessons[3].id, c: lessons[5].id, d: lessons[7].id };
  const lessonSnap = () => JSON.stringify(read(lf).lessons.map(l => { const c = Object.assign({}, l); delete c.reviewed; return c; }));
  const lessonRev = id => read(lf).lessons.find(l => l.id === id).reviewed;
  const lb = lessonSnap(), lineBefore = fs.readFileSync(path.join(tmp, lf), "utf8");
  const LHEAD = '"id","category","topic","summary","key points","what comes first","traps","mnemonic","compare table","canada note","needs review","reason","reviewed","reviewer verdict","comments"';
  const lrow = (id, v, c) => [q(id), q("Cat"), q("Topic"), q("Summary, text"), q("1. a"), q(""), q("1. t"), q(""), q(""), q(""), q("Clinical check"), q("why"), q(""), q(v), q(c)].join(",");
  const LCSV = "﻿" + [LHEAD, lrow(L.a, "OK", ""), lrow(L.b, "FIX", "Please change the second point"), lrow(L.c, "remove", "Not needed"), lrow(L.d, "", ""), lrow("les-does-not-exist", "OK", "")].join("\r\n") + "\r\n";
  const r = importReview({ csv: LCSV, root: tmp, date: "2026-12-13" });
  check(!r.fatal && r.ok.length === 1 && r.fix.length === 1 && r.remove.length === 1 && r.blank === 1 && r.unknown.length === 1, "a lesson review sheet is read: OK, FIX, REMOVE, blank and unknown ids are handled like questions");
  check(JSON.stringify(lessonRev(L.a)) === JSON.stringify({ verdict: "OK", date: "2026-12-13" }) && lessonRev(L.b) === undefined && lessonRev(L.c) === undefined && lessonRev(L.d) === undefined, "only the OK lesson gets reviewed: {verdict: OK, date}");
  check(lessonSnap() === lb && r.written.join() === lf, "no lesson id, text, key point or other field changed, and only the lesson file was written");
  check(report(r).includes(L.b) && report(r).includes("Please change the second point") && report(r).includes("Management of Care"), "the report lists the FIX lesson with its comment and where it is");
  check(importReview({ csv: LCSV, root: tmp, date: "2026-12-13" }).written.length === 0 && importReview({ csv: LCSV, root: tmp, date: "2026-12-13" }).ok.length === 0, "importing the same lesson sheet again changes nothing");
  const strip2 = t => { const o = JSON.parse(t); o.lessons.forEach(l => delete l.reviewed); return JSON.stringify(o, null, 1) + "\n"; };
  check(strip2(fs.readFileSync(path.join(tmp, lf), "utf8")) === strip2(lineBefore), "the lesson file is otherwise identical (same layout)");
  const lc = importReview({ csv: "﻿" + [LHEAD, lrow(L.a, "FIX", "now wrong")].join("\r\n") + "\r\n", root: tmp, date: "2026-12-14" });
  check(lessonRev(L.a) === undefined && lc.cleared.length === 1, "a lesson that was reviewed OK and now comes back FIX loses its label");
}

// ---- drug cards: the same columns, read by card id; only `reviewed` is written
{
  const df = "data/drug-classes.json", cards = read(df).cards, D = { a: cards[0].id, b: cards[1].id };
  const snap = () => { const o = read(df); o.cards.forEach(c => delete c.reviewed); return JSON.stringify(o); };
  const sb = snap();
  const r = importReview({ csv: `id,reviewer verdict,comments\n${D.a},OK,\n${D.b},FIX,"check the watch list"\ndc-does-not-exist,OK,\n`, root: tmp, date: "2026-12-13" });
  check(!r.fatal && r.ok.length === 1 && r.fix.length === 1 && r.unknown.length === 1 && read(df).cards[0].reviewed.verdict === "OK" && read(df).cards[1].reviewed === undefined && snap() === sb && r.written.join() === df, "a drug card review sheet is read: OK adds only the reviewed label, FIX changes nothing, no id changes");
  check(report(r).includes("Drug cards › " + cards[1].name) && report(r).includes("check the watch list"), "the report lists the FIX card with its name and comment");
}

// ---- visuals: the same columns, read by visual id; only `reviewed` is written
{
  const vf = "data/visuals.json", list = read(vf).visuals, V = { a: list[0].id, b: list[1].id };
  const snap = () => { const o = read(vf); o.visuals.forEach(v => delete v.reviewed); return JSON.stringify(o); };
  const sb = snap();
  const r = importReview({ csv: `id,reviewer verdict,comments\n${V.a},OK,\n${V.b},FIX,"move the label"\nvz-does-not-exist,OK,\n`, root: tmp, date: "2026-12-27" });
  const after = read(vf).visuals;
  check(!r.fatal && r.ok.length === 1 && r.fix.length === 1 && r.unknown.length === 1 && after[0].reviewed.verdict === "OK" && after[0].reviewed.date === "2026-12-27" && after[1].reviewed === undefined && snap() === sb && r.written.join() === vf, "a visual review sheet is read: OK adds only the reviewed label, FIX changes nothing, no id changes");
  check(report(r).includes("Visuals › " + list[1].title) && report(r).includes("move the label"), "the report lists the FIX visual with its title and comment");
}

check(hashDir() === realBefore, "the real question data was never touched by these tests");
fs.rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `\n${failed} check(s) FAILED` : "\nAll review import checks passed");
process.exit(failed ? 1 : 0);
