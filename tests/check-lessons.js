/* Checks the Quick lessons (data/lessons/<categoryId>.json). Run: node tests/check-lessons.js (tests/check-data.js runs the same checks).
   - every topic of a category that has a lesson file has exactly one lesson; ids are unique and do not clash with question ids
   - every learning point id a lesson names exists in the syllabus and belongs to that topic
   - every learning point of the topic is covered by at least one key point (uncovered ones are reported by name)
   - length limits (summary under 60 words, 3 to 5 sentences of at most 16 words; 4 to 7 key points of under 25 words; 1 to 3 traps) and a reading time under 2 minutes
   - no copied text: no 12-word run of a lesson also appears in the questions or case studies, and no 9-word run of a key point is a learning point's own text
   - needsReview on every lesson that has not been reviewed (reviewed: {verdict: "OK", date} is written only by tests/import-review.js); regional lessons have a regional canadaNote */
const fs = require("fs"), path = require("path");

const words = s => String(s || "").trim().split(/\s+/).filter(Boolean);
const norm = s => String(s || "").toLowerCase().replace(/<[^>]+>/g, " ").replace(/\*\*/g, "").replace(/[^a-z0-9À-ɏ]+/g, " ").trim().split(" ").filter(Boolean);
const sentences = s => String(s).split(/(?<=[.!?])\s+/).filter(Boolean);
const READ_WPM = 180; // a slow, careful reader (second language)

/* every piece of text of a lesson, for the copy and length checks */
function lessonText(l) {
  const t = [l.summary].concat((l.keyPoints || []).map(k => k.text), l.priorityRule ? [l.priorityRule] : [], l.traps || [], l.mnemonic ? [l.mnemonic.name, l.mnemonic.text] : [], l.canadaNote ? [l.canadaNote.text] : []);
  if (l.compareTable) t.push(l.compareTable.title, ...l.compareTable.columns, ...l.compareTable.rows.flat());
  return t.filter(Boolean);
}
const readingMinutes = l => words(lessonText(l).join(" ")).length / READ_WPM;

function loadLessons(root) {
  const dir = path.join(root, "data", "lessons");
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(f => f.endsWith(".json")).sort().map(f => ({ file: f, raw: JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) }));
}

function questionTexts(root) {
  const out = [], add = q => {
    const bits = [q.stem, q.rationale].concat(q.options || [], q.optionRationales || [], (q.rows || []).flatMap(r => [r.text, r.why]), (q.items || []).flatMap(r => [r.text, r.why]), (q.blanks || []).flatMap(b => [...(b.options || []), b.why]), (q.segments || []).flatMap(s => [s.text, s.why]), [q.template]);
    if (q.exhibit) bits.push(q.exhibit.text, q.exhibit.title);
    ["condition", "actions", "parameters"].forEach(k => { if (q[k]) bits.push(q[k].prompt, ...(q[k].options || []), ...(q[k].optionRationales || [])); });
    out.push(...bits.filter(Boolean));
  };
  fs.readdirSync(path.join(root, "data", "questions")).filter(f => f.endsWith(".json")).forEach(f => JSON.parse(fs.readFileSync(path.join(root, "data/questions", f), "utf8")).questions.forEach(add));
  JSON.parse(fs.readFileSync(path.join(root, "data/questions.json"), "utf8")).questions.forEach(add);
  const cs = path.join(root, "data/casestudies.json");
  if (fs.existsSync(cs)) JSON.parse(fs.readFileSync(cs, "utf8")).caseStudies.forEach(c => { out.push(c.summary); c.tabs.forEach(t => (t.entries || []).forEach(e => out.push(e.title, e.text))); c.questions.forEach(add); });
  return out;
}
const grams = (texts, n) => { const set = new Set(); texts.forEach(t => { const w = norm(t); for (let i = 0; i + n <= w.length; i++) set.add(w.slice(i, i + n).join(" ")); }); return set; };
const firstShared = (text, set, n) => { const w = norm(text); for (let i = 0; i + n <= w.length; i++) { const g = w.slice(i, i + n).join(" "); if (set.has(g)) return g; } return null; };

/* returns {errors: [], uncovered: [{lesson, point, text}], stats} */
function checkLessons(root) {
  const errors = [], uncovered = [], stats = { lessons: 0, maxWords: 0, maxMinutes: 0, bullets: 0 };
  const syl = JSON.parse(fs.readFileSync(path.join(root, "data/syllabus.json"), "utf8")), topics = {}, points = {};
  syl.categories.forEach(c => c.topics.forEach(t => { topics[t.id] = { cat: c.id, name: t.name, lps: t.learningPoints }; t.learningPoints.forEach(p => { points[p.id] = { topic: t.id, text: p.text }; }); }));
  const files = loadLessons(root);
  if (!files.length) return { errors, uncovered, stats };
  const qgrams = grams(questionTexts(root), 12), lpGrams = grams(Object.values(points).map(p => p.text).concat((syl.activityStatements || []).map(a => a.text)), 9);
  const qIds = new Set();
  fs.readdirSync(path.join(root, "data/questions")).filter(f => f.endsWith(".json")).forEach(f => JSON.parse(fs.readFileSync(path.join(root, "data/questions", f), "utf8")).questions.forEach(q => qIds.add(q.id)));
  const seenIds = new Set(), seenTopics = new Set();
  files.forEach(({ file, raw }) => {
    const catId = file.replace(/\.json$/, "");
    if (raw.categoryId !== catId) errors.push(`lessons/${file}: categoryId must be "${catId}"`);
    const cat = syl.categories.find(c => c.id === catId);
    if (!cat) { errors.push(`lessons/${file}: unknown category`); return; }
    const want = new Set(cat.topics.map(t => t.id)), got = new Set();
    raw.lessons.forEach(l => {
      const tag = `lesson ${l.id}`; stats.lessons++;
      if (!/^les-[a-z0-9-]+$/.test(l.id || "") || l.id !== "les-" + l.topicId) errors.push(`${tag}: the id must be "les-" + the topic id`);
      if (seenIds.has(l.id) || qIds.has(l.id)) errors.push(`${tag}: duplicate id`); seenIds.add(l.id);
      if (!want.has(l.topicId)) { errors.push(`${tag}: topic ${l.topicId} is not in ${catId}`); return; }
      if (got.has(l.topicId)) errors.push(`${tag}: two lessons for topic ${l.topicId}`); got.add(l.topicId); seenTopics.add(l.topicId);
      if (l.categoryId !== catId) errors.push(`${tag}: categoryId`);
      // summary
      const sw = words(l.summary).length, ss = sentences(l.summary || "");
      if (!l.summary || sw >= 60) errors.push(`${tag}: the summary has ${sw} words (needs fewer than 60)`);
      if (ss.length < 3 || ss.length > 5) errors.push(`${tag}: the summary has ${ss.length} sentences (needs 3 to 5)`);
      ss.forEach(s => { if (words(s).length > 16) errors.push(`${tag}: a summary sentence is too long (${words(s).length} words): "${s}"`); });
      // key points
      const kps = l.keyPoints || [];
      if (kps.length < 4 || kps.length > 7) errors.push(`${tag}: ${kps.length} key points (needs 4 to 7)`);
      stats.bullets += kps.length;
      const covered = new Set();
      kps.forEach((k, i) => {
        if (words(k.text).length >= 25) errors.push(`${tag}: key point ${i + 1} has ${words(k.text).length} words (needs fewer than 25)`);
        if (!Array.isArray(k.points) || !k.points.length) errors.push(`${tag}: key point ${i + 1} names no learning point`);
        (k.points || []).forEach(p => { if (!points[p]) errors.push(`${tag}: key point ${i + 1} names ${p}, which is not in the syllabus`); else if (points[p].topic !== l.topicId) errors.push(`${tag}: key point ${i + 1} names ${p}, which belongs to another topic`); else covered.add(p); });
        const lp = firstShared(k.text, lpGrams, 9); if (lp) errors.push(`${tag}: key point ${i + 1} repeats the syllabus wording ("${lp}…")`);
      });
      topics[l.topicId].lps.forEach(p => { if (!covered.has(p.id)) uncovered.push({ lesson: l.id, point: p.id, text: p.text }); });
      // optional parts
      if (l.priorityRule !== undefined && (typeof l.priorityRule !== "string" || !l.priorityRule.trim() || words(l.priorityRule).length > 30)) errors.push(`${tag}: priorityRule must be one short line (30 words at most)`);
      if (!Array.isArray(l.traps) || l.traps.length < 1 || l.traps.length > 3) errors.push(`${tag}: needs 1 to 3 traps`);
      (l.traps || []).forEach((t, i) => { if (words(t).length >= 30) errors.push(`${tag}: trap ${i + 1} is too long`); });
      if (l.mnemonic !== undefined) {
        const ok = ["SBAR", "ABC", "PDSA"]; // the well-known, widely taught ones; a new mnemonic must be added here on purpose, after it was checked
        if (!l.mnemonic.name || !l.mnemonic.text || !ok.includes(l.mnemonic.name)) errors.push(`${tag}: mnemonic "${l.mnemonic && l.mnemonic.name}" is not on the list of well-known mnemonics in tests/check-lessons.js`);
      }
      if (l.compareTable !== undefined) {
        const t = l.compareTable;
        if (!t.title || !Array.isArray(t.columns) || t.columns.length < 2 || t.columns.length > 3 || !Array.isArray(t.rows) || t.rows.length < 2 || t.rows.length > 6 || t.rows.some(r => !Array.isArray(r) || r.length !== t.columns.length)) errors.push(`${tag}: compareTable needs a title, 2 or 3 columns and 2 to 6 rows that fit the columns`);
        else if ([...t.columns, ...t.rows.flat()].some(c => words(c).length > 14)) errors.push(`${tag}: a table cell is too long (14 words at most, so it fits a phone)`);
      }
      if (l.canadaNote !== undefined && (!l.canadaNote.text || l.canadaNote.regional !== true || words(l.canadaNote.text).length > 45)) errors.push(`${tag}: canadaNote needs text (45 words at most) and regional: true`);
      // review state
      if (l.reviewed !== undefined) { if (!l.reviewed || l.reviewed.verdict !== "OK" || !/^\d{4}-\d{2}-\d{2}$/.test(l.reviewed.date || "") || Object.keys(l.reviewed).length !== 2) errors.push(`${tag}: reviewed must be {verdict: "OK", date: "YYYY-MM-DD"}`); }
      else if (l.needsReview !== true) errors.push(`${tag}: a lesson that is not reviewed must have needsReview: true`);
      if (l.needsReview !== true && l.reviewed === undefined) errors.push(`${tag}: needsReview`);
      if (l.needsReview === true && (!["clinical", "regional"].includes(l.reviewKind) || !l.reviewNote)) errors.push(`${tag}: needsReview needs reviewKind (clinical or regional) and a one-line reviewNote`);
      if (l.reviewKind === "regional" && !l.canadaNote) errors.push(`${tag}: a regional lesson needs a canadaNote saying what differs`);
      // length and reading time
      const all = lessonText(l), wc = words(all.join(" ")).length, min = readingMinutes(l);
      stats.maxWords = Math.max(stats.maxWords, wc); stats.maxMinutes = Math.max(stats.maxMinutes, min);
      if (min > 2) errors.push(`${tag}: reading time ${min.toFixed(1)} minutes (${wc} words; the limit is 2 minutes)`);
      // copied text
      all.forEach(t => { const g = firstShared(t, qgrams, 12); if (g) errors.push(`${tag}: copies a question's wording ("${g}…")`); });
      // no typed numbers that look like doses or lab ranges
      if (/\b\d+(\.\d+)?\s?(mg|mcg|g|mL|units?|mmol|mEq|mmHg|bpm|°C|%)\b/i.test(all.join(" "))) errors.push(`${tag}: contains a dose, lab value or vital sign number: read such numbers from the reference data instead`);
    });
    cat.topics.forEach(t => { if (!got.has(t.id)) errors.push(`lessons/${file}: no lesson for topic ${t.id}`); });
  });
  return { errors, uncovered, stats };
}

module.exports = { checkLessons, loadLessons, lessonText, readingMinutes, words, norm };

if (require.main === module) {
  const r = checkLessons(path.join(__dirname, ".."));
  console.log(`${r.stats.lessons} lessons, ${r.stats.bullets} key points; longest lesson ${r.stats.maxWords} words (${r.stats.maxMinutes.toFixed(1)} min to read)`);
  if (r.uncovered.length) { console.log(`\n${r.uncovered.length} learning point(s) not covered by any key point:`); r.uncovered.forEach(u => console.log(`  ${u.point}: ${u.text}`)); }
  else console.log("Every learning point of every lesson topic is covered by a key point.");
  if (r.errors.length) { console.log("\nProblems:"); r.errors.forEach(e => console.log("  ✘ " + e)); process.exit(1); }
  console.log("All lesson checks passed.");
}
