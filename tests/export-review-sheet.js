// Exports every question to a readable review sheet for a clinical reviewer (not part of the app):
//   node tests/export-review-sheet.js     writes review/question-review.md and review/question-review.csv
// Questions marked needsReview come first. The columns "Reviewer verdict" and "Comments" are left empty for the reviewer.
// tests/check-data.js fails when these files are out of date, so run this script after any change to the question banks.
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");

const plain = s => String(s == null ? "" : s).replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/\*\*/g, "").trim();
const L = i => "ABCDEFGH"[i];

function load() {
  const syl = JSON.parse(fs.readFileSync(path.join(root, "data/syllabus.json"), "utf8"));
  const cats = syl.categories.map(c => ({ id: c.id, name: c.name, topics: c.topics }));
  const catOf = id => cats.find(c => c.id === id);
  const topicName = id => { for (const c of cats) { const t = c.topics.find(t => t.id === id); if (t) return t.name; } return id; };
  const topicOrder = {}; cats.forEach((c, ci) => c.topics.forEach((t, ti) => { topicOrder[t.id] = ci * 100 + ti; }));
  const out = [];
  fs.readdirSync(path.join(root, "data/questions")).filter(f => f.endsWith(".json")).sort().forEach(f => {
    JSON.parse(fs.readFileSync(path.join(root, "data/questions", f), "utf8")).questions.forEach(q => out.push({ q, legacy: false, file: f }));
  });
  JSON.parse(fs.readFileSync(path.join(root, "data/questions.json"), "utf8")).questions.forEach(q => out.push({ q, legacy: true, file: "questions.json" }));
  const cf = path.join(root, "data/casestudies.json");
  if (fs.existsSync(cf)) JSON.parse(fs.readFileSync(cf, "utf8")).caseStudies.forEach(cs => cs.questions.forEach((q, i) => out.push({ q, legacy: false, file: "casestudies.json", cs, n: i + 1 })));
  return { cats, catOf, topicName, topicOrder, items: out };
}

// turns one question into plain-text fields
// the exhibits of a case-study question: what the question uses, written out as plain text
function caseContext(cs, q) {
  const bits = [`[Case study] ${plain(cs.title)}. ${plain(cs.client)} (${cs.group}, ${plain(cs.setting)}). Question ${q.caseStudy.step} of 6: ${q.cjStep}.`];
  const all = {};
  cs.tabs.forEach(t => (t.id === "vitals" ? t.rows : t.entries).forEach(e => { all[e.id] = { tab: t, e }; }));
  (q.uses || []).forEach(id => {
    const x = all[id]; if (!x) return;
    const { tab, e } = x;
    if (tab.id === "vitals") bits.push(`[${tab.label}] ${tab.columns.join(" | ")}\n${e.cells.join(" | ")}`);
    else if (e.text) bits.push(`[${tab.label}] ${plain(e.title)}: ${plain(e.text)}`);
    else bits.push(`[${tab.label}] ${plain(e.title)}\n${e.columns.join(" | ")}\n${e.rows.map(r => r.join(" | ")).join("\n")}`);
  });
  return bits.join("\n");
}
function describe(q, legacy, cs) {
  const key = legacy ? (q.type === "mcq" ? q.answer[0] : q.answer) : q.key;
  const f = { stem: plain(legacy ? q.stem : q.stem), options: "", key: "", why: "", rationale: plain(q.rationale), review: "", reason: "", reviewed: "" };
  if (q.exhibit) {
    const e = q.exhibit, bits = [];
    if (e.title) bits.push(plain(e.title));
    if (e.text) bits.push(plain(e.text));
    if (e.columns) bits.push(e.columns.join(" | ") + "\n" + e.rows.map(r => r.join(" | ")).join("\n"));
    if (e.ecg) bits.push(`ECG strip: ${e.ecg.rhythm}, rate ${e.ecg.rate}`);
    f.stem += "\n[Exhibit] " + bits.join("\n");
  }
  const opts = list => list.map((o, i) => `${L(i)}. ${plain(o)}`).join("\n");
  const whys = (list, why) => list.map((o, i) => `${L(i)}. ${plain(why[i])}`).join("\n");
  if (q.type === "mcq") {
    const options = legacy ? q.options : q.options;
    f.options = opts(options); f.key = L(key);
    if (q.optionRationales) f.why = whys(options, q.optionRationales);
  } else if (q.type === "sata") {
    f.options = opts(q.options); f.key = key.slice().sort((a, b) => a - b).map(L).join(", ");
    if (q.optionRationales) f.why = whys(q.options, q.optionRationales);
  } else if (q.type === "matrix" || q.type === "trend") {
    const rows = q.rows.map(r => ({ text: plain(r.text), key: legacy ? r.answer : r.key, why: plain(r.why || "") }));
    f.options = "Choose one column for each row.\nColumns: " + q.cols.map((c, i) => `${L(i)}. ${plain(c)}`).join(" | ") + "\nRows:\n" + rows.map((r, i) => `${i + 1}. ${r.text}`).join("\n");
    f.key = rows.map((r, i) => `${i + 1} → ${L(r.key)}`).join("; ");
    f.why = rows.map((r, i) => `${i + 1}. ${r.why}`).join("\n");
  } else if (q.type === "dropdown") {
    f.options = "Sentence: " + plain(q.template) + "\n" + q.blanks.map((b, i) => `Box ${i + 1}: ` + b.options.map((o, j) => `${L(j)}. ${plain(o)}`).join(" | ")).join("\n");
    f.key = q.blanks.map((b, i) => `Box ${i + 1} → ${L(b.key)}`).join("; ");
    f.why = q.blanks.map((b, i) => `Box ${i + 1}: ${plain(b.why)}`).join("\n");
  } else if (q.type === "highlight") {
    let n = 0;
    f.options = q.segments.map(s => s.key === undefined ? plain(s.text) : `[${++n}] ${plain(s.text)}`).join(" ").replace(/\s+/g, " ") + "\n(Selectable statements are numbered.)";
    n = 0; const right = [], why = [];
    q.segments.forEach(s => { if (s.key === undefined) return; n++; if (s.key) right.push(n); why.push(`${n}. ${s.key ? "(select) " : "(do not select) "}${plain(s.why)}`); });
    f.key = "Select: " + right.join(", "); f.why = why.join("\n");
  } else if (q.type === "dragdrop" && q.mode === "order") {
    f.options = "Shown in this (mixed) order:\n" + q.items.map((it, i) => `${i + 1}. ${plain(it.text)}`).join("\n");
    f.key = "Correct order:\n" + q.key.map((idx, pos) => `${pos + 1}. ${plain(q.items[idx].text)}`).join("\n");
    f.why = q.key.map((idx, pos) => `${pos + 1}. ${plain(q.items[idx].why)}`).join("\n");
  } else if (q.type === "dragdrop") {
    f.options = "Groups: " + q.bins.map((b, i) => `${L(i)}. ${plain(b)}`).join(" | ") + "\nItems:\n" + q.items.map((it, i) => `${i + 1}. ${plain(it.text)}`).join("\n");
    f.key = q.items.map((it, i) => `${i + 1} → ${L(it.key)}`).join("; ");
    f.why = q.items.map((it, i) => `${i + 1}. ${plain(it.why)}`).join("\n");
  } else if (q.type === "bowtie") {
    const part = (name, p, keys) => `${name} — ${plain(p.prompt)}\n` + p.options.map((o, i) => `${L(i)}. ${plain(o)}`).join("\n");
    f.options = [part("Condition", q.condition), part("Actions", q.actions), part("Parameters", q.parameters)].join("\n\n");
    f.key = `Condition: ${L(q.condition.key)}; Actions: ${q.actions.keys.map(L).join(", ")}; Parameters: ${q.parameters.keys.map(L).join(", ")}`;
    f.why = [["Condition", q.condition], ["Actions", q.actions], ["Parameters", q.parameters]].map(([n, p]) => p.optionRationales.map((w, i) => `${n} ${L(i)}. ${plain(w)}`).join("\n")).join("\n");
  } else if (q.type === "numeric") {
    f.options = `(The student types a number. Unit: ${q.unit}. ${plain(q.rounding.rule)})`;
    f.key = `${q.key} ${q.unit}`;
    f.why = "Working: " + q.calc.steps.map(s => `${plain(s.label)}: ${s.show}`).join("; ");
  }
  if (cs) { f.stem = caseContext(cs, q) + "\n[Question] " + f.stem; f.key += "\nScoring: " + plain(q.scoring); }
  if (q.reviewed) f.reviewed = `${q.reviewed.verdict}${q.reviewed.date ? " on " + q.reviewed.date : ""}`;
  if (q.needsReview) { f.review = q.reviewKind === "clinical" ? "Clinical check (real doubt about the clinical answer)" : "Regional (NCLEX model: provincial rules may differ)"; f.reason = plain(q.reviewNote); }
  return f;
}

function build() {
  const { cats, catOf, topicName, topicOrder, items } = load();
  const rows = items.map(({ q, legacy, cs }) => {
    const topicId = legacy ? q.topic : q.topicId, catId = topicId.split("--")[0], cat = catOf(catId);
    return { id: q.id, catId, category: cat ? cat.name : catId, topicId, topic: topicName(topicId), type: q.type === "dragdrop" ? "dragdrop " + (q.mode || "") : q.type, needs: !!q.needsReview, f: describe(q, legacy, cs), order: topicOrder[topicId] === undefined ? 99999 : topicOrder[topicId] };
  });
  rows.sort((a, b) => (b.needs - a.needs) || (a.order - b.order) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const counts = {}; cats.forEach(c => counts[c.id] = { name: c.name, total: 0, review: 0 });
  rows.forEach(r => { counts[r.catId].total++; if (r.needs) counts[r.catId].review++; });
  const total = rows.length, reviewTotal = rows.filter(r => r.needs).length;

  // ---- Markdown
  const md = [];
  md.push("# Question review sheet", "", "Generated from the question banks by `node tests/export-review-sheet.js`. Do not edit this file by hand: write the verdict and comments in your own copy or in the CSV file.", "");
  md.push("For each question, fill in **Reviewer verdict** (for example: Agree / Change / Remove) and **Comments**.", "", "## Number of questions", "", "| Category | Questions | Marked for review |", "| --- | ---: | ---: |");
  cats.forEach(c => md.push(`| ${c.name} | ${counts[c.id].total} | ${counts[c.id].review} |`));
  md.push(`| **All categories** | **${total}** | **${reviewTotal}** |`, "");
  const block = r => {
    const f = r.f, lines = [`### ${r.id}`, "", `- **Category:** ${r.category}`, `- **Topic:** ${r.topic}`, `- **Type:** ${r.type.trim()}`];
    if (r.needs) lines.push(`- **Needs review:** ${f.review}`, `- **Reason:** ${f.reason}`);
    if (f.reviewed) lines.push(`- **Reviewed:** ${f.reviewed}`);
    const field = (name, text) => { lines.push("", `**${name}**`, "", ...text.split("\n").map(l => (l ? "> " + l : ">"))); };
    field("Stem", f.stem); field("Options", f.options); field("Key (right answer)", f.key); field("Rationale", f.rationale);
    if (f.why) field("Why each choice", f.why);
    lines.push("", "**Reviewer verdict:** ", "", "**Comments:** ", "", "---", "");
    return lines.join("\n");
  };
  md.push(`## Marked for review (${reviewTotal})`, "");
  rows.filter(r => r.needs).forEach(r => md.push(block(r)));
  md.push(`## All other questions (${total - reviewTotal})`, "");
  rows.filter(r => !r.needs).forEach(r => md.push(block(r)));

  // ---- CSV (UTF-8 with a byte order mark so that Excel opens the accents and symbols correctly)
  const cell = s => '"' + String(s).replace(/"/g, '""') + '"';
  const header = ["id", "category", "topic", "type", "stem", "options", "key", "why each choice", "rationale", "needs review", "reason", "reviewed", "reviewer verdict", "comments"];
  const csv = [header.map(cell).join(",")].concat(rows.map(r => [r.id, r.category, r.topic, r.type.trim(), r.f.stem, r.f.options, r.f.key, r.f.why, r.f.rationale, r.f.review, r.f.reason, r.f.reviewed, "", ""].map(cell).join(","))).join("\r\n") + "\r\n";
  return { md: md.join("\n") + "\n", csv: "﻿" + csv, counts, total, reviewTotal };
}

// ---- quick lessons: review/lesson-review.csv and .md (same reviewer verdict / comments columns; tests/import-review.js reads the CSV)
function buildLessons() {
  const syl = JSON.parse(fs.readFileSync(path.join(root, "data/syllabus.json"), "utf8"));
  const REFJ = JSON.parse(fs.readFileSync(path.join(root, "data/reference.json"), "utf8"));
  const catName = {}, topicName = {}, order = {};
  syl.categories.forEach((c, ci) => { catName[c.id] = c.name; c.topics.forEach((t, ti) => { topicName[t.id] = t.name; order[t.id] = ci * 100 + ti; }); });
  const dir = path.join(root, "data/lessons"), rows = [];
  (fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith(".json")).sort() : []).forEach(f => {
    JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")).lessons.forEach(l => {
      const pointText = {}; syl.categories.forEach(c => c.topics.forEach(t => t.learningPoints.forEach(p => { pointText[p.id] = p.text; })));
      const tab = l.compareTable;
      rows.push({
        id: l.id, order: order[l.topicId] === undefined ? 99999 : order[l.topicId], needs: !!l.needsReview,
        category: catName[l.categoryId] || l.categoryId, topic: topicName[l.topicId] || l.topicId,
        summary: plain(l.summary),
        keyPoints: [(l.keyPoints || []).map((k, i) => `${i + 1}. ${plain(k.text)}${k.regional ? " [regional]" : ""} (covers ${k.points.map(p => p.split("--").pop()).join(", ")})`).join("\n"), (l.sections || []).map((x, n) => `Section ${n + 1}: ${plain(x.title)}\n${x.summary ? plain(x.summary) + "\n" : ""}${x.keyPoints.map((k, i) => `${i + 1}. ${plain(k.text)}${k.regional ? " [regional]" : ""} (covers ${k.points.map(p => p.split("--").pop()).join(", ")})`).join("\n")}${x.priorityRule ? `\nWhat comes first: ${plain(x.priorityRule)}` : ""}${x.trap ? `\nTrap: ${plain(x.trap)}` : ""}${x.compareTable ? `\n${plain(x.compareTable.title)}: ` + x.compareTable.rows.map(r => r.map(plain).join(" | ")).join(" / ") : ""}`).join("\n\n")].filter(Boolean).join("\n\n"),
        priority: plain(l.priorityRule || ""),
        traps: (l.traps || []).map((t, i) => `${i + 1}. ${plain(t)}`).join("\n"),
        mnemonic: l.mnemonic ? `${plain(l.mnemonic.name)}: ${plain(l.mnemonic.text)}` : "",
        refTable: [].concat(l.refTable || []).map(rt => `${plain(rt.title)}${rt.note ? ` [line shown: ${plain(rt.note)}]` : ""}: read from data/reference.json (${rt.source}${rt.ids ? ": " + rt.ids.concat(rt.under || []).join(", ") : ""})` + (rt.source === "keyNumbers" ? rt.ids.concat(rt.under || []).map(id => { const it = (REFJ.keyNumbers.items || []).find(x => x.id === id); return it ? `\n- ${plain(it.label)}: ${plain(it.value)} [${it.confidence}; ${plain(it.region)}]${it.studentNote ? ` Note shown: ${plain(it.studentNote)}` : ""}` : ""; }).join("") : "")).join("\n"),
        table: tab ? `${plain(tab.title)}${tab.regional ? " [regional]" : ""}\n${tab.columns.map(plain).join(" | ")}\n${tab.rows.map(r => r.map(plain).join(" | ")).join("\n")}` : "",
        canada: l.canadaNote ? plain(l.canadaNote.text) + " [regional]" : "",
        review: l.needsReview ? (l.reviewKind === "clinical" ? "Clinical check (real doubt about the clinical answer)" : "Regional (NCLEX model: provincial rules may differ)") : "",
        reason: l.needsReview ? plain(l.reviewNote) : "",
        reviewed: l.reviewed ? `${l.reviewed.verdict}${l.reviewed.date ? " on " + l.reviewed.date : ""}` : ""
      });
    });
  });
  rows.sort((a, b) => (b.needs - a.needs) || (a.order - b.order) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const md = ["# Lesson review sheet", "", "Generated from `data/lessons/` by `node tests/export-review-sheet.js`. Do not edit this file by hand: write the verdict (OK, FIX or REMOVE) and comments in `lesson-review.csv`.", "", `${rows.length} lessons, ${rows.filter(r => r.needs).length} marked for review.`, ""];
  const q = (name, text) => text ? ["", `**${name}**`, "", ...text.split("\n").map(l => (l ? "> " + l : ">"))] : [];
  rows.forEach(r => md.push(...[`### ${r.id}`, "", `- **Category:** ${r.category}`, `- **Topic:** ${r.topic}`].concat(r.needs ? [`- **Needs review:** ${r.review}`, `- **Reason:** ${r.reason}`] : [], r.reviewed ? [`- **Reviewed:** ${r.reviewed}`] : []),
    ...q("Summary", r.summary), ...q("Key points", r.keyPoints), ...q("What comes first", r.priority), ...q("Traps", r.traps), ...q("Mnemonic", r.mnemonic), ...q("Compare table", r.table), ...q("Reference table", r.refTable), ...q("Canada note", r.canada),
    "", "**Reviewer verdict:** ", "", "**Comments:** ", "", "---", ""));
  const cell = s => '"' + String(s).replace(/"/g, '""') + '"';
  const header = ["id", "category", "topic", "summary", "key points", "what comes first", "traps", "mnemonic", "compare table", "canada note", "needs review", "reason", "reviewed", "reviewer verdict", "comments"];
  const csv = [header.map(cell).join(",")].concat(rows.map(r => [r.id, r.category, r.topic, r.summary, r.keyPoints, r.priority, r.traps, r.mnemonic, [r.table, r.refTable].filter(Boolean).join("\n\n"), r.canada, r.review, r.reason, r.reviewed, "", ""].map(cell).join(","))).join("\r\n") + "\r\n";
  return { md: md.join("\n") + "\n", csv: "﻿" + csv, total: rows.length, reviewTotal: rows.filter(r => r.needs).length };
}

// ---- drug cards: review/drugcard-review.csv and .md (same reviewer verdict / comments columns; tests/import-review.js reads the CSV)
function buildDrugCards() {
  const data = JSON.parse(fs.readFileSync(path.join(root, "data/drug-classes.json"), "utf8")), ref = JSON.parse(fs.readFileSync(path.join(root, "data/reference.json"), "utf8"));
  const group = id => (data.groups.find(g => g.id === id) || {}).name || id;
  const list = a => a.map((t, i) => `${i + 1}. ${plain(t)}`).join("\n");
  const labValue = (rt, id) => rt.source === "labs" ? (x => x ? `${x.name}: ${x.range}` : id)(ref.labs.find(l => l.id === id)) : (x => x ? `${x.label}: ${x.value}` : id)(ref.keyNumbers.items.find(k => k.id === id));
  const rows = data.cards.map(c => {
    const h = c.antidoteId && ref.highAlert.find(x => x.id === c.antidoteId);
    return {
      id: c.id, needs: !!c.needsReview, group: group(c.group), name: c.name, what: plain(c.what), examples: c.examples.join(", "), uses: plain(c.uses),
      before: list(c.before), watch: list(c.watch), teach: list(c.teach), priority: plain(c.priorityRule), trap: plain(c.trap),
      antidote: h ? `${h.drug}: ${h.antidote}. ${h.watch}` : "",
      labs: [].concat(c.refTable || []).map(rt => `${rt.title} (read from data/reference.json):\n` + rt.ids.map(id => "- " + plain(labValue(rt, id))).join("\n")).join("\n"),
      review: c.needsReview ? "Clinical check (real doubt about the clinical answer)" : "", reason: c.needsReview ? plain(c.reviewNote) : "",
      reviewed: c.reviewed ? `${c.reviewed.verdict}${c.reviewed.date ? " on " + c.reviewed.date : ""}` : ""
    };
  });
  const header = ["id", "group", "name", "what it does", "examples", "used for", "before you give it", "watch for", "teach the client", "priority rule", "trap", "antidote (from reference)", "lab values (from reference)", "needs review", "reason", "reviewed", "reviewer verdict", "comments"];
  const cell = s => '"' + String(s).replace(/"/g, '""') + '"';
  const csv = [header.map(cell).join(",")].concat(rows.map(r => [r.id, r.group, r.name, r.what, r.examples, r.uses, r.before, r.watch, r.teach, r.priority, r.trap, r.antidote, r.labs, r.review, r.reason, r.reviewed, "", ""].map(cell).join(","))).join("\r\n") + "\r\n";
  const md = ["# Drug card review sheet", "", "Generated from `data/drug-classes.json` by `node tests/export-review-sheet.js`. Do not edit this file by hand: write the verdict (OK, FIX or REMOVE) and comments in `drugcard-review.csv`.", "", `${rows.length} drug cards, ${rows.filter(r => r.needs).length} marked for review.`, ""];
  const q = (name, text) => text ? ["", `**${name}**`, "", ...text.split("\n").map(l => (l ? "> " + l : ">"))] : [];
  rows.forEach(r => md.push(...[`### ${r.id}`, "", `- **Class:** ${r.name}`, `- **Group:** ${r.group}`].concat(r.needs ? [`- **Needs review:** ${r.review}`, `- **Reason:** ${r.reason}`] : [], r.reviewed ? [`- **Reviewed:** ${r.reviewed}`] : []),
    ...q("What it does", r.what), ...q("Examples", r.examples), ...q("Used for", r.uses), ...q("Before you give it", r.before), ...q("Watch for", r.watch), ...q("Teach the client", r.teach), ...q("What comes first", r.priority), ...q("Trap", r.trap), ...q("Antidote", r.antidote), ...q("Lab values", r.labs),
    "", "**Reviewer verdict:** ", "", "**Comments:** ", "", "---", ""));
  return { md: md.join("\n") + "\n", csv: "\ufeff" + csv, total: rows.length };
}

// ---- visuals (data/visuals.json): review/visual-review.csv and .md (same reviewer verdict / comments columns; tests/import-review.js reads the CSV)
function buildVisuals() {
  const data = JSON.parse(fs.readFileSync(path.join(root, "data/visuals.json"), "utf8"));
  const group = id => (data.groups.find(g => g.id === id) || {}).name || id;
  const rows = data.visuals.map(v => ({
    id: v.id, needs: !!v.needsReview, title: v.title, group: group(v.group), kind: v.kind,
    parts: v.parts.map((p, i) => `${i + 1}. ${plain(p.label)}: ${plain(p.why)}`).join("\n"),
    steps: (v.steps || []).map((s, i) => `${i + 1}. ${s.view ? "[" + ((v.views || []).find(x => x.id === s.view) || {}).label + "] " : ""}${plain(s.title)}: ${plain(s.text)}`).join("\n"),
    quiz: (v.quiz || []).map((q, i) => `${i + 1}. ${plain(q.prompt)} -> ${plain((v.parts.find(p => p.id === q.partId) || {}).label || q.partId)}`)
      .concat((v.order || []).map(o => `Put in order, "${plain(o.title)}" (right order): ` + o.items.map((it, i) => `${i + 1}) ${plain(it.text)} [${plain(it.why)}]`).join("; "))).join("\n"),
    description: [plain(v.summary)]
      .concat((v.views || []).filter(x => x.ecg).map(x => `[${plain(x.label)}] rhythm strip shown: ${x.ecg.rhythm}. ${plain(x.ecg.note)}`))
      .concat([].concat(v.refTable || [], ...(v.views || []).map(x => x.refTable || [])).map(rt => `Table "${plain(rt.title)}", read from data/reference.json (${rt.source}: ${(rt.ids || []).join(", ")})`)).join("\n"), module: "js/viz/" + v.id.slice(3) + ".js",
    review: v.needsReview ? "Clinical check (real doubt about the clinical answer)" : "", reason: v.needsReview ? plain(v.reviewNote) : "",
    reviewed: v.reviewed ? `${v.reviewed.verdict}${v.reviewed.date ? " on " + v.reviewed.date : ""}` : ""
  }));
  const header = ["id", "title", "group", "kind", "parts", "steps", "quiz", "description", "needs review", "reason", "reviewed", "reviewer verdict", "comments"];
  const cell = s => '"' + String(s).replace(/"/g, '""') + '"';
  const csv = [header.map(cell).join(",")].concat(rows.map(r => [r.id, r.title, r.group, r.kind, r.parts, r.steps, r.quiz, r.description, r.review, r.reason, r.reviewed, "", ""].map(cell).join(","))).join("\r\n") + "\r\n";
  const md = ["# Visuals review sheet", "", "Generated from `data/visuals.json` by `node tests/export-review-sheet.js`. Do not edit this file by hand: write the verdict (OK, FIX or REMOVE) and comments in `visual-review.csv`.", "",
    "The pictures are drawn by code: please also **open each one in the app** (Learn > Visuals) and check the drawing itself (shapes, positions, routes and movements).", "", `${rows.length} visuals, ${rows.filter(r => r.needs).length} marked for review.`, ""];
  const q = (name, text) => text ? ["", `**${name}**`, "", ...text.split("\n").map(l => (l ? "> " + l : ">"))] : [];
  rows.forEach(r => md.push(...[`### ${r.id}`, "", `- **Title:** ${r.title}`, `- **Group:** ${r.group}`, `- **Kind:** ${r.kind}`, `- **Drawn by:** ${r.module}`].concat(r.needs ? [`- **Needs review:** ${r.review}`, `- **Reason:** ${r.reason}`] : [], r.reviewed ? [`- **Reviewed:** ${r.reviewed}`] : []),
    ...q("Description", r.description), ...q("Parts", r.parts), ...q("Steps", r.steps), ...q("Quiz", r.quiz),
    "", "**Reviewer verdict:** ", "", "**Comments:** ", "", "---", ""));
  return { md: md.join("\n") + "\n", csv: "\ufeff" + csv, total: rows.length };
}

module.exports = { build, buildLessons, buildDrugCards, buildVisuals };

if (require.main === module) {
  const r = build(), dir = path.join(root, "review");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "question-review.md"), r.md);
  fs.writeFileSync(path.join(dir, "question-review.csv"), r.csv);
  Object.values(r.counts).forEach(c => console.log(String(c.total).padStart(4), c.name + (c.review ? `  (${c.review} marked for review)` : "")));
  console.log(String(r.total).padStart(4), "questions in all, of which", r.reviewTotal, "are marked for review");
  console.log("wrote review/question-review.md and review/question-review.csv");
  const lr = buildLessons();
  fs.writeFileSync(path.join(dir, "lesson-review.md"), lr.md);
  fs.writeFileSync(path.join(dir, "lesson-review.csv"), lr.csv);
  console.log(String(lr.total).padStart(4), "lessons, of which", lr.reviewTotal, "are marked for review");
  console.log("wrote review/lesson-review.md and review/lesson-review.csv");
  const dc = buildDrugCards();
  fs.writeFileSync(path.join(dir, "drugcard-review.md"), dc.md);
  fs.writeFileSync(path.join(dir, "drugcard-review.csv"), dc.csv);
  console.log(String(dc.total).padStart(4), "drug cards: wrote review/drugcard-review.md and review/drugcard-review.csv");
  const vz = buildVisuals();
  fs.writeFileSync(path.join(dir, "visual-review.md"), vz.md);
  fs.writeFileSync(path.join(dir, "visual-review.csv"), vz.csv);
  console.log(String(vz.total).padStart(4), "visuals: wrote review/visual-review.md and review/visual-review.csv");
}
