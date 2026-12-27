/* Checks the Visuals (data/visuals.json, js/viz/, css/visuals.css). Run: node tests/check-visuals.js (tests/check-data.js runs the same checks).
   - ids are unique, start with "vz-", and each has its module js/viz/<name>.js that registers that id; every module file is in VIZ in sw.js
   - every visual has a title, a known group, a kind, a summary under 40 words, parts with a label (under 6 words), a "why" (under 25 words)
     and a colour token that css/visuals.css defines; step titles are under 6 words and step texts under 25; quiz prompts point at real parts
   - no digits and no spelled-out amounts in any text (numbers only come from data/reference.json through refTable); no external links
   - safe messaging: no word that names a way to self-harm
   - every topic id and lesson id exists; needsReview (label "clinical") with a reason, unless reviewed: {verdict: "OK", date}
   - size limits: the 3D engine under 30 KB, every other file in js/viz under 40 KB */
const fs = require("fs"), path = require("path"), vm = require("vm");
const { words } = require("./check-lessons.js");
const ENGINE_MAX = 30 * 1024, MODULE_MAX = 40 * 1024;
const NUMBER_WORDS = /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|ninety|hundred|thousand|half|quarter)[- ](milligrams?|micrograms?|grams?|millilit(?:er|re)s?|litres?|liters?|units?|mg|mcg|ml|cm|mm|centimet\w+|millimet\w+|inch(?:es)?|degrees?|mmhg|beats|breaths|seconds?|minutes?|hours?|days?|weeks?|months?|years?|percent)\b/i;
const SELF_HARM = /\b(hang(ing)?|noose|rope|firearms?|guns?|razor|jump(ing)?|bridge|poison(ing)?|lethal|how to (kill|harm|end))\b/i;
const KINDS = ["3d", "diagram", "animation"];
const ECG_RHYTHMS = ["nsr", "sinus-tach", "sinus-brady", "afib", "pvc", "vtach", "vfib", "asystole"];

function checkVisuals(root) {
  const errors = [], read = f => fs.readFileSync(path.join(root, f), "utf8"), json = f => JSON.parse(read(f));
  const data = json("data/visuals.json"), syl = json("data/syllabus.json"), sw = read("sw.js"), css = read("css/visuals.css");
  const topics = new Set(syl.categories.flatMap(c => c.topics.map(t => t.id)));
  const lessons = new Set(fs.readdirSync(path.join(root, "data/lessons")).filter(f => f.endsWith(".json")).flatMap(f => json("data/lessons/" + f).lessons.map(l => l.id)));
  const colors = new Set([...css.matchAll(/--vz-([a-z0-9-]+):/g)].map(m => m[1]));
  const vizList = JSON.parse(sw.match(/const VIZ = (\[[\s\S]*?\]);/)[1].replace(/,\s*\]/, "]"));
  const groups = new Set((data.groups || []).map(g => g.id)), ids = new Set();

  const files = fs.readdirSync(path.join(root, "js/viz")).filter(f => f.endsWith(".js"));
  files.map(f => "js/viz/" + f).concat("css/visuals.css").forEach(f => { if (!vizList.includes(f)) errors.push(`sw.js VIZ does not list ${f}`); });
  vizList.forEach(f => { if (!fs.existsSync(path.join(root, f))) errors.push(`sw.js VIZ lists a missing file ${f}`); });
  files.forEach(f => {
    const size = fs.statSync(path.join(root, "js/viz", f)).size, max = f === "engine.js" ? ENGINE_MAX : MODULE_MAX;
    if (size >= max) errors.push(`js/viz/${f} is ${size} bytes (limit ${max})`);
  });
  [...files.map(f => "js/viz/" + f), "css/visuals.css"].forEach(f => { const u = read(f).match(/https?:\/\/[^\s"'`)]+/); if (u) errors.push(`${f} has an external address: ${u[0]}`); });
  const html = read("index.html");
  if (/src="js\/viz\/|href="css\/visuals\.css"/.test(html)) errors.push("index.html must not load the visuals at start-up (they are loaded when opened)");

  /* which ids each module registers */
  const registered = {};
  files.forEach(f => [...read("js/viz/" + f).matchAll(/VIZ\.add\("(vz-[a-z0-9-]+)"/g)].forEach(m => { registered[m[1]] = f; }));
  Object.keys(registered).forEach(id => { if (!data.visuals.some(v => v.id === id)) errors.push(`js/viz/${registered[id]} draws ${id}, which is not in data/visuals.json`); });

  const text = (E, what, t, max) => {
    if (typeof t !== "string" || !t.trim()) return E(`${what} is missing`);
    if (max && words(t).length >= max) E(`${what} has ${words(t).length} words (needs fewer than ${max}): "${t}"`);
    const d = t.match(/\d|[½¼¾⅓⅔°]/); if (d) E(`${what} has a typed number: "${t}"`);
    const n = t.match(NUMBER_WORDS); if (n) E(`${what} has a spelled-out amount ("${n[0]}")`);
    if (/https?:|www\./i.test(t)) E(`${what} has a web address`);
    const s = t.match(SELF_HARM); if (s) E(`safe messaging: "${s[0]}" must not appear (${what})`);
  };
  (data.groups || []).forEach(g => text(m => errors.push(`group ${g.id}: ${m}`), "name", g.name, 6));
  (data.visuals || []).forEach(v => {
    const E = m => errors.push(`${v.id || "(no id)"}: ${m}`);
    if (!/^vz-[a-z0-9]+(-[a-z0-9]+)*$/.test(v.id || "")) E('the id must look like "vz-..."');
    if (ids.has(v.id)) E("duplicate id"); ids.add(v.id);
    const allowed = ["id", "title", "group", "kind", "topicIds", "lessonIds", "summary", "views", "parts", "steps", "quiz", "quizOrdered", "order", "refTable", "needsReview", "reviewKind", "reviewNote", "reviewed"];
    Object.keys(v).forEach(k => { if (!allowed.includes(k)) E(`unknown field ${k}`); });
    if (registered[v.id] !== v.id.slice(3) + ".js") E(`needs js/viz/${String(v.id).slice(3)}.js with VIZ.add("${v.id}", ...)`);
    text(E, "title", v.title, 6);
    if (!groups.has(v.group)) E(`unknown group ${v.group}`);
    if (!KINDS.includes(v.kind)) E(`kind must be one of ${KINDS.join(", ")}`);
    text(E, "summary", v.summary, 40);
    if (!Array.isArray(v.topicIds) || !v.topicIds.length) E("needs topicIds");
    (v.topicIds || []).forEach(t => { if (!topics.has(t)) E(`unknown topic ${t}`); });
    (v.lessonIds || []).forEach(l => { if (!lessons.has(l)) E(`unknown lesson ${l}`); });
    const views = new Set((v.views || []).map(x => x.id));
    (v.views || []).forEach(x => {
      text(E, `view ${x.id} label`, x.label, 6);
      if (x.ecg) { // a rhythm strip under the picture: only rhythms the app already draws
        if (!ECG_RHYTHMS.includes(x.ecg.rhythm) || !(x.ecg.rate >= 0)) E(`view ${x.id}: unknown rhythm strip`);
        text(E, `view ${x.id} rhythm note`, x.ecg.note, 25);
      }
    });
    (v.order || []).forEach((o, i) => { // "put it in order": items are written in the right order
      text(E, `order ${i + 1} title`, o.title, 8);
      if (!Array.isArray(o.items) || o.items.length < 3) E(`order ${i + 1} needs at least 3 items`);
      (o.items || []).forEach((it, k) => { text(E, `order ${i + 1} item ${k + 1}`, it.text, 25); text(E, `order ${i + 1} item ${k + 1} reason`, it.why, 25); });
    });
    [].concat(v.refTable || [], ...(v.views || []).map(x => x.refTable || [])).forEach(rt => { // a table read from data/reference.json; its numbers are never typed here
      text(E, "table title", rt.title, 8);
      const ref = json("data/reference.json"), pool = { labs: ref.labs, vitals: ref.vitals, keyNumbers: ref.keyNumbers.items }[rt.source];
      if (!pool) return E(`table source "${rt.source}" is not in data/reference.json`);
      (rt.ids || []).concat(rt.under || []).forEach(id => { if (!pool.some(x => x.id === id)) E(`table id ${id} is not in data/reference.json (${rt.source})`); });
      if (rt.note) text(E, "table note", rt.note, 25);
    });
    const parts = new Set();
    if (!Array.isArray(v.parts) || v.parts.length < 2) E("needs parts");
    (v.parts || []).forEach(p => {
      if (!p.id || parts.has(p.id)) E(`duplicate or missing part id ${p.id}`); parts.add(p.id);
      text(E, `part ${p.id} label`, p.label, 6);
      text(E, `part ${p.id} "why it matters"`, p.why, 25);
      if (!colors.has(p.color)) E(`part ${p.id}: unknown colour token ${p.color}`);
      (p.views || []).forEach(x => { if (!views.has(x)) E(`part ${p.id}: unknown view ${x}`); });
    });
    if (v.kind === "animation" && !(v.steps || []).length) E("an animation needs steps");
    (v.steps || []).forEach((s, i) => {
      text(E, `step ${i + 1} title`, s.title, 6);
      text(E, `step ${i + 1} text`, s.text, 25);
      if (!Array.isArray(s.highlight)) E(`step ${i + 1} needs highlight[]`);
      (s.highlight || []).forEach(h => { if (!parts.has(h)) E(`step ${i + 1}: unknown part ${h}`); });
      if (s.view && !views.has(s.view)) E(`step ${i + 1}: unknown view ${s.view}`);
    });
    if (!Array.isArray(v.quiz) || v.quiz.length < 3) E("needs at least 3 quiz prompts");
    (v.quiz || []).forEach((q, i) => {
      text(E, `quiz ${i + 1} prompt`, q.prompt, 25);
      if (!parts.has(q.partId)) E(`quiz ${i + 1}: unknown part ${q.partId}`);
      if (q.view && !views.has(q.view)) E(`quiz ${i + 1}: unknown view ${q.view}`);
      const p = (v.parts || []).find(x => x.id === q.partId);
      if (p && q.view && p.views && !p.views.includes(q.view)) E(`quiz ${i + 1}: ${q.partId} is not shown in view ${q.view}`);
    });
    if (v.reviewed !== undefined) {
      const r = v.reviewed;
      if (!r || r.verdict !== "OK" || !/^\d{4}-\d{2}-\d{2}$/.test(r.date || "") || Object.keys(r).length !== 2) E('reviewed must be {verdict: "OK", date: "YYYY-MM-DD"}');
    }
    if (v.needsReview !== true || v.reviewKind !== "clinical") E('needs needsReview: true and reviewKind: "clinical"');
    text(E, "reviewNote", v.reviewNote, 45);
  });
  return { errors, count: (data.visuals || []).length };
}
module.exports = { checkVisuals };

if (require.main === module) {
  const r = checkVisuals(path.join(__dirname, ".."));
  r.errors.forEach(e => console.log("✘ " + e));
  console.log(r.errors.length ? `${r.errors.length} problem(s) in the visuals` : `visuals OK: ${r.count} visuals`);
  process.exit(r.errors.length ? 1 : 0);
}
