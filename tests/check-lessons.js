/* Checks the Quick lessons (data/lessons/<categoryId>.json). Run: node tests/check-lessons.js (tests/check-data.js runs the same checks).
   - every topic of a category that has a lesson file has exactly one lesson; ids are unique and do not clash with question ids
   - every learning point id a lesson names exists in the syllabus and belongs to that topic
   - every learning point of the topic is covered by at least one key point (uncovered ones are reported by name)
   - length limits (summary under 60 words, 3 to 5 sentences of at most 16 words; 4 to 7 key points of under 25 words; 1 to 3 traps) and a reading time under 2 minutes
   - no copied text: no 12-word run of a lesson also appears in the questions or case studies, and no 9-word run of a key point is a learning point's own text
   - no number of any kind that is not read from data/reference.json (no typed doses, lab values or vital signs), no spelled-out dose such as "five milligrams"
   - every antidote named (protamine, naloxone, ...) sits in the same sentence or table row as the drug it belongs to (the pairs agree with data/reference.json highAlert)
   - parts marked regional: true (a key point or the compare table) need a regional lesson with a Canada note
   - a lesson may have `sections` instead of `keyPoints` (one short block per body system: title, summary, 3 to 5 key points, priorityRule, trap, optional table). Each section is checked like a small lesson (limits, reading time under 2 minutes, numbers, antidotes), and the learning points are covered by the key points of all its sections together
   - `refTable: {title, source: "labs" | "vitals" | "keyNumbers", ids?, under?, layout?}`: a table that the app reads from data/reference.json when it draws the lesson (so a lab range or a vital sign is never typed in a lesson); the test checks the source and the ids exist
   - needsReview on every lesson that has not been reviewed (reviewed: {verdict: "OK", date} is written only by tests/import-review.js); regional lessons have a regional canadaNote */
const fs = require("fs"), path = require("path");

const words = s => String(s || "").trim().split(/\s+/).filter(Boolean);
const norm = s => String(s || "").toLowerCase().replace(/<[^>]+>/g, " ").replace(/\*\*/g, "").replace(/[^a-z0-9À-ɏ]+/g, " ").trim().split(" ").filter(Boolean);
const sentences = s => String(s).split(/(?<=[.!?])\s+/).filter(Boolean);
const READ_WPM = 180; // a slow, careful reader (second language)

/* every number (as written) that data/reference.json contains: the only numbers a lesson may use, because they are read from there */
const plainText = t => String(t).replace(/\s+/g, " ").toLowerCase();
/* the sentences of every devNote (very short ones such as "Not used." are skipped): none of them may appear on screen */
const devPhrases = items => (items || []).flatMap(it => String(it.devNote || "").split(/(?<=\.)\s+/)).filter(x => x.length >= 15).map(x => plainText(x.replace(/\.$/, "")));
function referenceNumbers(root) {
  const set = new Set(), walk = v => { if (typeof v === "string") (v.replace(/<[^>]+>/g, " ").match(/\d+(?:[.,]\d+)?/g) || []).forEach(n => set.add(n)); else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === "object") Object.values(v).forEach(walk); };
  const ref = JSON.parse(fs.readFileSync(path.join(root, "data/reference.json"), "utf8")); delete ref.keyNumbers; // key numbers are shown by reading them from the data (refTable), never typed in a lesson
  walk(ref);
  return set;
}
const NUMBER_WORDS = /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|hundred|thousand|half)\s+(milligrams?|micrograms?|grams?|kilograms?|millilit(?:er|re)s?|litres?|liters?|units?|millimoles?|milliequivalents?|mmol|meq|mg|mcg|ml|mmhg|beats|breaths|degrees|percent|per cent)\b/i;
/* antidote -> the drug it belongs to (the same pairs as highAlert in data/reference.json). The antidote may only be named together with its drug. */
const ANTIDOTES = [
  [/protamine/i, /heparin/i], [/vitamin k/i, /warfarin|anticoagulant/i], [/naloxone/i, /opioid|morphine|narcotic|fentanyl|hydromorphone/i],
  [/flumazenil/i, /benzodiazepine|lorazepam|diazepam/i], [/acetylcysteine/i, /acetaminophen|paracetamol/i], [/digoxin immune fab/i, /digoxin/i],
  [/calcium gluconate/i, /magnesium|hyperkalemia|high potassium/i], [/glucagon/i, /insulin|hypoglyc|low blood (glucose|sugar)/i]
];
/* the units in which an antidote and its drug must appear together: each sentence, and each table row */
function textUnits(l) {
  const sents = t => String(t || "").split(/(?<=[.!?])\s+/).filter(Boolean);
  const u = [].concat(sents(l.summary), ...(l.keyPoints || []).map(k => sents(k.text)), sents(l.priorityRule), ...(l.traps || []).map(sents), l.mnemonic ? sents(l.mnemonic.text) : [], l.canadaNote ? sents(l.canadaNote.text) : []);
  const tab = t => { u.push(t.title + " " + t.columns.join(" ")); t.rows.forEach(r => u.push(r.join(" | "))); };
  if (l.compareTable) tab(l.compareTable);
  (l.sections || []).forEach(x => { u.push(...sents(x.title), ...sents(x.summary), ...x.keyPoints.flatMap(k => sents(k.text)), ...sents(x.priorityRule), ...sents(x.trap)); if (x.compareTable) tab(x.compareTable); });
  return u;
}

/* every piece of text of a lesson, for the copy and length checks */
const tableText = t => t ? [t.title, ...t.columns, ...t.rows.flat()] : [];
const sectionText = x => [x.title, x.summary].concat((x.keyPoints || []).map(k => k.text), x.priorityRule ? [x.priorityRule] : [], x.trap ? [x.trap] : [], tableText(x.compareTable)).filter(Boolean);
function lessonText(l) {
  const t = [l.summary].concat((l.keyPoints || []).map(k => k.text), l.priorityRule ? [l.priorityRule] : [], l.traps || [], l.mnemonic ? [l.mnemonic.name, l.mnemonic.text] : [], l.canadaNote ? [l.canadaNote.text] : [], tableText(l.compareTable));
  (l.sections || []).forEach(x => t.push(...sectionText(x)));
  return t.filter(Boolean);
}
const readingMinutes = l => words(lessonText(l).join(" ")).length / READ_WPM;
const sectionMinutes = x => words(sectionText(x).join(" ")).length / READ_WPM;
const MAX_SECTIONS_MIN = 12; // a sectioned lesson is collapsed, so the whole may be long; each section must read in under 2 minutes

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
  const seenIds = new Set(), seenTopics = new Set(), refNums = referenceNumbers(root), keyShown = {};
  const refData = JSON.parse(fs.readFileSync(path.join(root, "data/reference.json"), "utf8")), high = refData.highAlert;
  ANTIDOTES.forEach(([a, d]) => { if (!high.some(h => a.test(h.antidote) && d.test(h.drug))) errors.push(`the antidote list in tests/check-lessons.js (${a}) does not match highAlert in data/reference.json`); });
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
      // key points: one list, or sections (each with its own key points)
      const sections = l.sections, covered = new Set();
      const checkKps = (kps, where, lo, hi) => {
        if (kps.length < lo || kps.length > hi) errors.push(`${tag}${where}: ${kps.length} key points (needs ${lo} to ${hi})`);
        stats.bullets += kps.length;
        kps.forEach((k, i) => {
          if (words(k.text).length >= 25) errors.push(`${tag}${where}: key point ${i + 1} has ${words(k.text).length} words (needs fewer than 25)`);
          if (!Array.isArray(k.points) || !k.points.length) errors.push(`${tag}${where}: key point ${i + 1} names no learning point`);
          (k.points || []).forEach(p => { if (!points[p]) errors.push(`${tag}${where}: key point ${i + 1} names ${p}, which is not in the syllabus`); else if (points[p].topic !== l.topicId) errors.push(`${tag}${where}: key point ${i + 1} names ${p}, which belongs to another topic`); else covered.add(p); });
          if (k.regional !== undefined && k.regional !== true) errors.push(`${tag}${where}: key point ${i + 1}: regional can only be true`);
          const lp = firstShared(k.text, lpGrams, 9); if (lp) errors.push(`${tag}${where}: key point ${i + 1} repeats the syllabus wording ("${lp}…")`);
        });
      };
      const checkTable = (t, where) => {
        if (!t.title || !Array.isArray(t.columns) || t.columns.length < 2 || t.columns.length > 3 || !Array.isArray(t.rows) || t.rows.length < 2 || t.rows.length > 7 || t.rows.some(r => !Array.isArray(r) || r.length !== t.columns.length)) errors.push(`${tag}${where}: compareTable needs a title, 2 or 3 columns and 2 to 7 rows that fit the columns`);
        else if ([...t.columns, ...t.rows.flat()].some(c => words(c).length > 14)) errors.push(`${tag}${where}: a table cell is too long (14 words at most, so it fits a phone)`);
        if (t.regional !== undefined && t.regional !== true) errors.push(`${tag}${where}: compareTable.regional can only be true`);
      };
      // side sections: a lesson that keeps its own list of key points may add one or two short sections (a title and key points), e.g. to set irrigation apart
      const side = sections !== undefined && l.keyPoints !== undefined;
      if (side) checkKps(l.keyPoints, "", 4, 7);
      if (sections !== undefined) {
        if (side && (!Array.isArray(sections) || sections.length < 1 || sections.length > 2)) errors.push(`${tag}: a lesson with its own key points may add 1 or 2 short sections`);
        if (!side && (!Array.isArray(sections) || sections.length < 3 || sections.length > 12)) errors.push(`${tag}: needs 3 to 12 sections`);
        const sids = new Set();
        (Array.isArray(sections) ? sections : []).forEach((x, n) => {
          const w = ` section ${n + 1}`;
          if (!/^sec-[a-z0-9-]+$/.test(x.id || "") || sids.has(x.id)) errors.push(`${tag}${w}: needs a unique id like "sec-breathing"`); sids.add(x.id);
          if (!x.title || words(x.title).length > 8) errors.push(`${tag}${w}: needs a short title`);
          if (side) {
            checkKps(x.keyPoints || [], w, 1, 5);
            Object.keys(x).forEach(k => { if (!["id", "title", "keyPoints"].includes(k)) errors.push(`${tag}${w}: a short side section has only id, title and keyPoints`); });
          } else {
          const xs = sentences(x.summary || ""); if (!x.summary || words(x.summary).length >= 45 || xs.length < 2 || xs.length > 3) errors.push(`${tag}${w}: the summary needs 2 or 3 sentences and under 45 words`);
          xs.forEach(q => { if (words(q).length > 16) errors.push(`${tag}${w}: a summary sentence is too long ("${q}")`); });
          checkKps(x.keyPoints || [], w, 3, 5);
          if (typeof x.priorityRule !== "string" || !x.priorityRule.trim() || words(x.priorityRule).length > 30) errors.push(`${tag}${w}: needs a priorityRule of one short line (30 words at most)`);
          if (typeof x.trap !== "string" || !x.trap.trim() || words(x.trap).length >= 30) errors.push(`${tag}${w}: needs one trap (under 30 words)`);
          if (x.compareTable !== undefined) checkTable(x.compareTable, w);
          }
          if (sectionMinutes(x) > 2) errors.push(`${tag}${w}: reading time ${sectionMinutes(x).toFixed(1)} minutes (the limit is 2 minutes for each section)`);
          if (!side && new Set((x.keyPoints || []).flatMap(k => k.points || [])).size < 2) errors.push(`${tag}${w}: covers fewer than 2 learning points`);
          stats.sections = (stats.sections || 0) + 1; stats.maxSection = Math.max(stats.maxSection || 0, sectionMinutes(x));
        });
        if (readingMinutes(l) > MAX_SECTIONS_MIN) errors.push(`${tag}: the whole lesson reads in ${readingMinutes(l).toFixed(1)} minutes (the limit is ${MAX_SECTIONS_MIN})`);
      } else checkKps(l.keyPoints || [], "", 4, 7);
      topics[l.topicId].lps.forEach(p => { if (!covered.has(p.id)) uncovered.push({ lesson: l.id, point: p.id, text: p.text }); });
      // optional parts
      if (l.priorityRule !== undefined && (typeof l.priorityRule !== "string" || !l.priorityRule.trim() || words(l.priorityRule).length > 30)) errors.push(`${tag}: priorityRule must be one short line (30 words at most)`);
      if (sections === undefined || side ? (!Array.isArray(l.traps) || l.traps.length < 1 || l.traps.length > 3) : (l.traps !== undefined && (!Array.isArray(l.traps) || l.traps.length > 3))) errors.push(`${tag}: needs 1 to 3 traps (a lesson with sections may have none, because each section has its own)`);
      (l.traps || []).forEach((t, i) => { if (words(t).length >= 30) errors.push(`${tag}: trap ${i + 1} is too long`); });
      if (l.mnemonic !== undefined) {
        const ok = ["SBAR", "ABC", "PDSA", "RACE"]; // the well-known, widely taught ones; a new mnemonic must be added here on purpose, after it was checked
        if (!l.mnemonic.name || !l.mnemonic.text || !ok.includes(l.mnemonic.name)) errors.push(`${tag}: mnemonic "${l.mnemonic && l.mnemonic.name}" is not on the list of well-known mnemonics in tests/check-lessons.js`);
      }
      if (l.compareTable !== undefined) checkTable(l.compareTable, "");
      if (l.refTable !== undefined) { // tables read live from data/reference.json: only the source and the ids are stored, never a number
        [].concat(l.refTable).forEach(rt => {
          const list = rt && (rt.source === "keyNumbers" ? (refData.keyNumbers || {}).items : refData[rt.source]);
          if (!rt || !rt.title || !Array.isArray(list)) { errors.push(`${tag}: refTable needs a title and a source that exists in data/reference.json (labs, vitals or keyNumbers)`); return; }
          Object.keys(rt).forEach(k => { if (!["title", "source", "ids", "under", "layout", "note"].includes(k)) errors.push(`${tag}: refTable has an unknown field ${k}`); });
          const shownIds = (rt.ids || []).concat(rt.under || []); // "under": items shown below the table
          shownIds.forEach(id => { if (!list.some(x => x.id === id)) errors.push(`${tag}: refTable names ${id}, which is not in data/reference.json`); });
          if ((rt.source === "labs" || rt.source === "keyNumbers") && (!rt.ids || !rt.ids.length)) errors.push(`${tag}: a ${rt.source} refTable must list what it shows (ids)`);
          if (rt.source !== "keyNumbers" && (rt.under !== undefined || rt.layout !== undefined)) errors.push(`${tag}: under and layout belong to keyNumbers tables only`);
          if (rt.layout !== undefined && !["schedule", "list", "ranges"].includes(rt.layout)) errors.push(`${tag}: refTable layout must be "schedule", "list" or "ranges"`);
          if (rt.note !== undefined && (typeof rt.note !== "string" || !rt.note.trim() || words(rt.note).length > 20 || /\d/.test(rt.note) || rt.source !== "keyNumbers")) errors.push(`${tag}: a refTable note is one plain line (20 words at most, no digits) on a keyNumbers table`);
          if (rt.source === "keyNumbers") {
            const topic = l.topicId.split("--")[1];
            shownIds.forEach(id => { const it = list.find(x => x.id === id); if (it && !(it.lessonIds || []).includes(topic)) errors.push(`${tag}: key number ${id} is not meant for this lesson (its lessonIds are ${(it.lessonIds || []).join(", ")})`); keyShown[id] = (keyShown[id] || new Set()).add(topic); });
          }
        });
      }
      if (((l.keyPoints || []).some(k => k.regional) || (l.compareTable && l.compareTable.regional) || (l.sections || []).some(x => x.keyPoints.some(k => k.regional) || (x.compareTable && x.compareTable.regional))) && (l.reviewKind !== "regional" || !l.canadaNote)) errors.push(`${tag}: a part marked regional needs reviewKind "regional" and a canadaNote that says what differs`);
      if (l.canadaNote !== undefined && (!l.canadaNote.text || l.canadaNote.regional !== true || words(l.canadaNote.text).length > 45)) errors.push(`${tag}: canadaNote needs text (45 words at most) and regional: true`);
      // review state
      if (l.reviewed !== undefined) { if (!l.reviewed || l.reviewed.verdict !== "OK" || !/^\d{4}-\d{2}-\d{2}$/.test(l.reviewed.date || "") || Object.keys(l.reviewed).length !== 2) errors.push(`${tag}: reviewed must be {verdict: "OK", date: "YYYY-MM-DD"}`); }
      else if (l.needsReview !== true) errors.push(`${tag}: a lesson that is not reviewed must have needsReview: true`);
      if (l.needsReview !== true && l.reviewed === undefined) errors.push(`${tag}: needsReview`);
      if (l.needsReview === true && (!["clinical", "regional"].includes(l.reviewKind) || !l.reviewNote)) errors.push(`${tag}: needsReview needs reviewKind (clinical or regional) and a one-line reviewNote`);
      if (l.reviewKind === "regional" && !l.canadaNote) errors.push(`${tag}: a regional lesson needs a canadaNote saying what differs`);
      // length and reading time
      const all = lessonText(l), wc = words(all.join(" ")).length, min = readingMinutes(l);
      stats.maxWords = Math.max(stats.maxWords, wc); stats.maxMinutes = Math.max(stats.maxMinutes, sections === undefined || side ? min : (stats.maxSection || 0));
      if ((sections === undefined || side) && min > 2) errors.push(`${tag}: reading time ${min.toFixed(1)} minutes (${wc} words; the limit is 2 minutes)`);
      // safe messaging (mental health): a lesson never names a way to self-harm, and a self-harm lesson never promises secrecy
      if (l.categoryId === "psychosocial-integrity") {
        const m = lessonText(l).join(" ").match(/\b(hang(ing)?|noose|rope|firearms?|guns?|razor|jump(ing)?|bridge|poison(ing)?|lethal|how to (kill|harm|end))\b/i);
        if (m) errors.push(`${tag}: safe messaging: the word "${m[0]}" must not appear in a mental health lesson`);
      }
      // copied text
      all.forEach(t => { const g = firstShared(t, qgrams, 12); if (g) errors.push(`${tag}: copies a question's wording ("${g}…")`); });
      // no typed numbers: doses, lab values and vital signs are read from data/reference.json, never typed in a lesson
      const joined = all.join(" ");
      if (/\b\d+(\.\d+)?\s?(mg|mcg|g|mL|units?|mmol|mEq|mmHg|bpm|°C|%)\b/i.test(joined)) errors.push(`${tag}: contains a dose, lab value or vital sign number: read such numbers from the reference data instead`);
      (joined.match(/\d+(?:[.,]\d+)?/g) || []).forEach(n => { if (!refNums.has(n)) errors.push(`${tag}: the number ${n} is not in data/reference.json (no typed doses, lab values or vital signs; leave it out)`); });
      const nw = joined.match(NUMBER_WORDS); if (nw) errors.push(`${tag}: a spelled-out number with a unit ("${nw[0]}"): no typed doses, lab values or vital signs`);
      // antidotes only with their own drug
      textUnits(l).forEach(u => ANTIDOTES.forEach(([a, d]) => { if (a.test(u) && !d.test(u)) errors.push(`${tag}: names ${u.match(a)[0]} without its drug in the same sentence or row ("${u.slice(0, 70)}…")`); }));
    });
    cat.topics.forEach(t => { if (!got.has(t.id)) errors.push(`lessons/${file}: no lesson for topic ${t.id}`); });
  });
  // key numbers (data/reference.json "keyNumbers"): every item has a source and a confidence, every link is https, and they match the source file exactly
  const kn = refData.keyNumbers;
  if (!kn || !Array.isArray(kn.items) || !Array.isArray(kn.sources)) errors.push("data/reference.json: keyNumbers (items and sources) is missing");
  else {
    const CONF = ["verified", "verified-with-variation", "verified-with-discrepancy", "secondary", "partly-verified"], srcIds = new Set(), itemIds = new Set();
    kn.sources.forEach(x => { if (srcIds.has(x.id)) errors.push(`keyNumbers: duplicate source id ${x.id}`); srcIds.add(x.id); if (!x.title || !/^https:\/\//.test(x.url || "")) errors.push(`keyNumbers: source ${x.id} needs a title and an https link`); });
    kn.items.forEach(it => {
      if (itemIds.has(it.id)) errors.push(`keyNumbers: duplicate id ${it.id}`); itemIds.add(it.id);
      if (!it.label || !it.value || !it.region) errors.push(`keyNumbers: ${it.id} needs a label, a value and a region`);
      if ("note" in it) errors.push(`keyNumbers: ${it.id} still has a "note" field (it was replaced by studentNote and devNote)`);
      if (!CONF.includes(it.confidence)) errors.push(`keyNumbers: ${it.id} has no valid confidence`);
      if (!Array.isArray(it.sourceIds) || !it.sourceIds.length) errors.push(`keyNumbers: ${it.id} has no source`);
      (it.sourceIds || []).forEach(sid => { if (!srcIds.has(sid)) errors.push(`keyNumbers: ${it.id} names the unknown source ${sid}`); });
      if (!(it.lessonIds || []).length) errors.push(`keyNumbers: ${it.id} names no lesson`);
      // every lesson an item is meant for shows it, and no other lesson does (set 3 lessonIds are suggestions: the ones deliberately not used are listed here)
      const NOT_USED = { "transfusion-timing": ["medication-administration"] };
      const shown = keyShown[it.id] || new Set();
      (it.lessonIds || []).forEach(t => { if (!shown.has(t) && !(NOT_USED[it.id] || []).includes(t)) errors.push(`keyNumbers: ${it.id} is meant for the lesson ${t}, which does not show it`); });
      shown.forEach(t => { if (!(it.lessonIds || []).includes(t)) errors.push(`keyNumbers: ${it.id} is shown in ${t}, which is not in its lessonIds`); });
    });
    ["pendingVerification", "teachInWordsOnly_followPolicy"].forEach(k => { if (refData[k] || kn[k]) errors.push(`data/reference.json: ${k} must not be in the data (those items are not verified; see review/numbers-pending.md)`); });
    // exact copy of the source files (set 1, then 2, then 3): no id, value, wording or note is changed; a source in both files is kept once
    const sets = [["source/key-numbers-set1.json", 22], ["source/key-numbers-set2.json", 6], ["source/key-numbers-set3.json", 5]].map(([f, n]) => { const p = path.join(root, f); if (!fs.existsSync(p)) return null;
      const sf = JSON.parse(fs.readFileSync(p, "utf8")); if (sf.items.length !== n) errors.push(`${f} should hold ${n} items`); return sf; }).filter(Boolean);
    if (sets.length === 3) {
      const items = sets.flatMap(x => x.items), sources = new Map();
      sets.flatMap(x => x.sources).forEach(x => { if (sources.has(x.id) && JSON.stringify(sources.get(x.id)) !== JSON.stringify(x)) errors.push(`two source files give different sources for the id ${x.id}`); sources.set(x.id, x); });
      if (JSON.stringify(items) !== JSON.stringify(kn.items)) errors.push("data/reference.json keyNumbers.items differ from the files in source/ (copy them exactly)");
      if (JSON.stringify([...sources.values()]) !== JSON.stringify(kn.sources)) errors.push("data/reference.json keyNumbers.sources differ from the files in source/");
    }
    // devNote is for developers only: none of it may be in anything the app shows (lessons, reference tables, flashcards), and no code may read it
    const shownData = Object.assign({}, refData); delete shownData.keyNumbers;
    const texts = [["data/reference.json", JSON.stringify(shownData)], ["data/exam-guide.json", fs.readFileSync(path.join(root, "data/exam-guide.json"), "utf8")],
      ["the key numbers that are shown", JSON.stringify(kn.items.map(it => [it.label, it.value, it.region, it.studentNote]))]]
      .concat(fs.readdirSync(path.join(root, "data/lessons")).map(f => [`data/lessons/${f}`, fs.readFileSync(path.join(root, "data/lessons", f), "utf8")]))
      .concat(fs.readdirSync(path.join(root, "review")).map(f => [`review/${f}`, fs.readFileSync(path.join(root, "review", f), "utf8")]));
    devPhrases(kn.items).forEach(ph => texts.forEach(([where, t]) => { if (plainText(t).includes(ph)) errors.push(`${where}: contains devNote text ("${ph.slice(0, 60)}…"), which must never be shown`); }));
    fs.readdirSync(path.join(root, "js"), { recursive: true }).filter(f => f.endsWith(".js")).forEach(f => { if (fs.readFileSync(path.join(root, "js", f), "utf8").includes("devNote")) errors.push(`js/${f}: app code must not read devNote`); });
    // the Piaget ages in tests/reference-ranges.js agree with the key numbers
    const pg = kn.items.find(x => x.id === "piaget-ages"), R = require("./reference-ranges.js"), P = R.PIAGET, v = pg ? pg.value : "";
    [`Sensorimotor: birth to about ${P.sensorimotor[1]} years`, `Preoperational: about ${P.preoperational[0]} to ${P.preoperational[1]} years`, `Concrete operations: about ${P["concrete operational"][0]} to ${P["concrete operational"][1]} years`, `Formal operations: ${R.PIAGET_FORMAL_FROM}`]
      .forEach(x => { if (!v.includes(x)) errors.push(`tests/reference-ranges.js Piaget ages disagree with keyNumbers piaget-ages ("${x}" is not in it)`); });
    // the infant rates in tests/reference-ranges.js agree with the key numbers
    const pv = (kn.items.find(x => x.id === "peds-vitals") || {}).value || "", I = R.PEDS_VITALS.infant;
    [`infant 1 month to 1 year ${I.hr[0]}-${I.hr[1]} / ${I.hr[2]}-`, `infant under 1 year ${I.rr[0]}-${I.rr[1]}`]
      .forEach(x => { if (!pv.includes(x)) errors.push(`tests/reference-ranges.js infant rates disagree with keyNumbers peds-vitals ("${x}" is not in it)`); });
    // Erikson: adolescence and young adulthood meet at the age in the key numbers, with one year of tolerance either way
    const er = kn.items.find(x => x.id === "erikson-ages"), E = R.ERIKSON, A = E["identity versus role confusion"], Y = E["intimacy versus isolation"];
    [`adolescence, about ${A[0]} to ${A[1]} years`, `young adult, about ${Y[0]} to ${Y[1]} years`].forEach(x => { if (!(er ? er.value : "").includes(x)) errors.push(`tests/reference-ranges.js Erikson ages disagree with keyNumbers erikson-ages ("${x}" is not in it)`); });
    const fits = (stage, ageYears) => R.verify({ kind: "stage", theory: "erikson", stage, ageYears, ageText: "" + ageYears }, { text: "" + ageYears, a: stage, ans: stage }).length === 0;
    const tries = [["identity versus role confusion", 17, true], ["identity versus role confusion", 19, true], ["identity versus role confusion", 20, false], ["intimacy versus isolation", 19, true], ["intimacy versus isolation", 17, true], ["intimacy versus isolation", 16, false]];
    tries.forEach(([st, age, want]) => { if (fits(st, age) !== want) errors.push(`tests/reference-ranges.js: age ${age} should ${want ? "" : "not "}be accepted for ${st}`); });
  }
  return { errors, uncovered, stats };
}

module.exports = { devPhrases, plainText, sectionMinutes, checkLessons, referenceNumbers, ANTIDOTES, textUnits, loadLessons, lessonText, readingMinutes, words, norm };

if (require.main === module) {
  const r = checkLessons(path.join(__dirname, ".."));
  console.log(`${r.stats.lessons} lessons, ${r.stats.bullets} key points; longest lesson ${r.stats.maxWords} words (${r.stats.maxMinutes.toFixed(1)} min to read; for a lesson with sections: its longest section)`);
  if (r.stats.sections) console.log(`${r.stats.sections} sections in sectioned lessons; the longest reads in ${r.stats.maxSection.toFixed(1)} min`);
  if (r.uncovered.length) { console.log(`\n${r.uncovered.length} learning point(s) not covered by any key point:`); r.uncovered.forEach(u => console.log(`  ${u.point}: ${u.text}`)); }
  else console.log("Every learning point of every lesson topic is covered by a key point.");
  if (r.errors.length) { console.log("\nProblems:"); r.errors.forEach(e => console.log("  ✘ " + e)); process.exit(1); }
  console.log("All lesson checks passed.");
}
