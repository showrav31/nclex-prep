/* Checks the drug cards (data/drug-classes.json). Run: node tests/check-drugcards.js (tests/check-data.js runs the same checks).
   - ids are unique, start with "dc-" and never clash with another id; every card has a known group and every required field
   - word limits: "what it does" under 40 words; 2 to 4 bullets each for before / watch / teach, each under 25 words; priority rule under 25; trap under 30
   - no typed numbers in any card text (only the names H2, SGLT2, GLP-1 and B12): lab values come from data/reference.json through card.refTable,
     and no dose, unit or spelled-out amount appears
   - an antidote is never typed: card.antidoteId must be the highAlert entry of that card's own drug, and no antidote name appears in any other card
   - safe messaging: no word that names a way to self-harm
   - every related lesson id exists; needsReview (label "clinical") with a reason unless reviewed: {verdict: "OK", date} */
const fs = require("fs"), path = require("path");
const { ANTIDOTES, words } = require("./check-lessons.js");

/* which card may show which highAlert entry (an entry can only sit on the card of its own drug) */
const ANTIDOTE_CARD = {
  "antidote-heparin": "dc-heparins", "antidote-warfarin": "dc-warfarin", "antidote-opioids": "dc-opioids", "antidote-benzodiazepines": "dc-benzodiazepines",
  "antidote-insulin": "dc-insulin", "antidote-digoxin": "dc-digoxin", "antidote-magnesium": "dc-magnesium-sulfate", "antidote-acetaminophen": "dc-acetaminophen"
};
/* antidote words that may appear in the text of the card of their own drug only (for example warfarin teaching about vitamin K foods) */
const OWN_WORDS = [[/protamine/i, "dc-heparins"], [/vitamin k/i, "dc-warfarin"], [/naloxone/i, "dc-opioids"], [/flumazenil/i, "dc-benzodiazepines"],
  [/acetylcysteine/i, "dc-acetaminophen"], [/digoxin immune/i, "dc-digoxin"], [/calcium gluconate/i, "dc-magnesium-sulfate"], [/glucagon/i, "dc-insulin"]];
const SELF_HARM = /\b(hang(ing)?|noose|rope|firearms?|guns?|razor|jump(ing)?|bridge|poison(ing)?|lethal|how to (kill|harm|end))\b/i;
const NAMES_WITH_DIGITS = /\b(H2|SGLT2|GLP-1|B12)\b/g;
const NUMBER_WORDS = /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|hundred|thousand|half)\s+(milligrams?|micrograms?|grams?|millilit(?:er|re)s?|litres?|liters?|units?|mg|mcg|ml|mmhg|beats|breaths|seconds?|minutes?|hours?|days?|weeks?|months?|years?|percent)\b/i;
const BULLETS = ["before", "watch", "teach"];
const cardTexts = c => [c.name, c.what, c.uses, c.priorityRule, c.trap].concat(c.examples || [], ...BULLETS.map(k => c[k] || []));

function checkDrugCards(root) {
  const errors = [], read = f => JSON.parse(fs.readFileSync(path.join(root, f), "utf8"));
  const data = read("data/drug-classes.json"), ref = read("data/reference.json");
  const lessonIds = new Set();
  fs.readdirSync(path.join(root, "data/lessons")).filter(f => f.endsWith(".json")).forEach(f => read("data/lessons/" + f).lessons.forEach(l => lessonIds.add(l.id)));
  const groups = new Set((data.groups || []).map(g => g.id)), used = new Set(), ids = new Set(), names = new Set();
  if (!Array.isArray(data.cards) || data.cards.length < 35) errors.push("needs at least 35 drug cards");
  (data.cards || []).forEach(c => {
    const E = m => errors.push(`drug card ${c.id || "(no id)"}: ${m}`);
    if (!/^dc-[a-z0-9]+(-[a-z0-9]+)*$/.test(c.id || "")) E('the id must look like "dc-..."');
    if (ids.has(c.id)) E("duplicate id"); ids.add(c.id);
    if (names.has(c.name)) E("duplicate name"); names.add(c.name);
    if (!groups.has(c.group)) E(`unknown group ${c.group}`); used.add(c.group);
    ["name", "what", "uses", "priorityRule", "trap"].forEach(k => { if (typeof c[k] !== "string" || !c[k].trim()) E(`needs ${k}`); });
    if (!Array.isArray(c.examples) || !c.examples.length || c.examples.length > 7) E("needs 1 to 7 generic examples");
    if (words(c.what).length >= 40) E(`"what it does" has ${words(c.what).length} words (needs fewer than 40)`);
    BULLETS.forEach(k => {
      if (!Array.isArray(c[k]) || c[k].length < 2 || c[k].length > 4) E(`${k} needs 2 to 4 bullets`);
      (c[k] || []).forEach(t => { if (words(t).length >= 25) E(`a "${k}" bullet has ${words(t).length} words (needs fewer than 25)`); });
    });
    if (words(c.priorityRule).length >= 25) E("the priority rule is too long (under 25 words)");
    if (words(c.trap).length >= 30) E("the trap is too long (under 30 words)");
    const allowed = ["id", "name", "group", "what", "examples", "uses", "before", "watch", "teach", "priorityRule", "trap", "lessonIds", "antidoteId", "refTable", "needsReview", "reviewKind", "reviewNote", "reviewed"];
    Object.keys(c).forEach(k => { if (!allowed.includes(k)) E(`unknown field ${k}`); });
    const text = cardTexts(c).join(" ");
    const digits = text.replace(NAMES_WITH_DIGITS, "").match(/\d+/);
    if (digits) E(`contains a typed number (${digits[0]}): doses, ranges and timings are never typed in a card`);
    const nw = text.match(NUMBER_WORDS); if (nw) E(`contains a spelled-out amount or timing ("${nw[0]}")`);
    if (/[½¼¾⅓⅔]/.test(text)) E("contains a fraction sign");
    const sh = text.match(SELF_HARM); if (sh) E(`safe messaging: the word "${sh[0]}" must not appear`);
    OWN_WORDS.forEach(([re, own]) => { if (re.test(text) && c.id !== own) E(`names "${text.match(re)[0]}", which may only appear on ${own}`); });
    if (c.antidoteId !== undefined) {
      const h = (ref.highAlert || []).find(x => x.id === c.antidoteId);
      if (!h) E(`antidoteId ${c.antidoteId} is not in highAlert (data/reference.json)`);
      else if (ANTIDOTE_CARD[c.antidoteId] !== c.id) E(`antidoteId ${c.antidoteId} belongs to another drug`);
      else if (!ANTIDOTES.some(([a, d]) => a.test(h.antidote) && d.test(h.drug))) E("the highAlert entry is not a known antidote pair");
    }
    if (c.refTable !== undefined) [].concat(c.refTable).forEach(rt => {
      const list = rt && (rt.source === "labs" ? ref.labs : rt.source === "keyNumbers" ? (ref.keyNumbers || {}).items : null);
      if (!rt || !rt.title || !list || !Array.isArray(rt.ids) || !rt.ids.length) return E("refTable needs a title, a source (labs or keyNumbers) and ids");
      Object.keys(rt).forEach(k => { if (!["title", "source", "ids"].includes(k)) E(`refTable has an unknown field ${k}`); });
      if (/\d/.test(rt.title)) E("a refTable title may not contain a number");
      rt.ids.forEach(id => { if (!list.some(x => x.id === id)) E(`refTable names ${id}, which is not in data/reference.json`); });
    });
    if (!Array.isArray(c.lessonIds) || !c.lessonIds.length) E("needs at least one related lesson id");
    (c.lessonIds || []).forEach(l => { if (!lessonIds.has(l)) E(`related lesson ${l} does not exist`); });
    if (c.reviewed !== undefined) { const r = c.reviewed; if (!r || r.verdict !== "OK" || !/^\d{4}-\d{2}-\d{2}$/.test(r.date || "") || Object.keys(r).length !== 2) E('reviewed must be {verdict: "OK", date} (only tests/import-review.js writes it)'); }
    else if (c.needsReview !== true) E("a card that is not reviewed must have needsReview: true");
    if (c.needsReview === true && (c.reviewKind !== "clinical" || !c.reviewNote)) E('needsReview needs reviewKind "clinical" and a reviewNote');
  });
  groups.forEach(g => { if (!used.has(g)) errors.push(`drug card group ${g} has no card`); });
  // the app loads the file and keeps it for offline use
  if (!fs.readFileSync(path.join(root, "js/drugs.js"), "utf8").includes('const DRUG_FILE = "drug-classes"')) errors.push("js/drugs.js must load drug-classes");
  if (!fs.readFileSync(path.join(root, "sw.js"), "utf8").includes('"data/drug-classes.json"')) errors.push("sw.js DATA does not list data/drug-classes.json");
  return { errors, count: (data.cards || []).length, antidotes: (data.cards || []).filter(c => c.antidoteId).length };
}
module.exports = { checkDrugCards, ANTIDOTE_CARD, cardTexts };

if (require.main === module) {
  const r = checkDrugCards(path.join(__dirname, ".."));
  console.log(`${r.count} drug cards, ${r.antidotes} with an antidote line read from the reference data`);
  if (r.errors.length) { console.log("\nProblems:"); r.errors.forEach(e => console.log("  ✘ " + e)); process.exit(1); }
  console.log("All drug card checks passed.");
}
