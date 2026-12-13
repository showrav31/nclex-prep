/* Tests for the practice drill generators (js/drillgen.js).
   Run: node tests/test-drills.js
   For every drill kind it makes 2000 questions from seeds 1..2000 and checks each one against an INDEPENDENT re-computation: the dosage numbers are read back out of the
   question text and worked out again with plain formulas written in this file (nothing from the generator is reused for the answer); the ABG classifier is compared with a
   hand-written table of 30 cases and with tests/interpret.js; lab flags are compared with tests/interpret.js and the flashcard ranges in data/reference.json.
   DRILLGEN_JS=<path> runs the same tests on another copy of the generator (used to prove the tests fail when a generator is broken). */
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const Drills = require(process.env.DRILLGEN_JS ? path.resolve(process.env.DRILLGEN_JS) : path.join(root, "js", "drillgen.js"));
const calc = require("./calc.js"), interp = require("./interpret.js");

let fails = 0, checks = 0;
const failMsgs = new Set();
function ok(cond, msg) { checks++; if (!cond) { fails++; if (failMsgs.size < 60) failMsgs.add(msg); } }
const N = 2000;
const num = s => Number(String(s).replace(/,/g, ""));
const rnd = (x, d) => Number(Math.round(Number(x + "e" + d)) + "e-" + d);   // half up, written here again on purpose
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));

const KINDS = Object.keys(Drills.KINDS);
ok(KINDS.length === 12, "12 drill kinds");
const make = (kind, seed, o) => Drills.make(kind, seed, o);

/* ---------- 1. shared checks on every question ---------- */
const all = {};
for (const kind of KINDS) {
  all[kind] = [];
  const ids = new Set();
  for (let s = 1; s <= N; s++) {
    const q = make(kind, s);
    all[kind].push(q);
    ok(q.id === `drill-${kind}-${s.toString(36)}`, `${kind}: id format (${q.id})`);
    ids.add(q.id);
    const again = make(kind, s);
    ok(JSON.stringify(q) === JSON.stringify(again), `${kind} seed ${s}: the same seed must give the same question`);
    const back = Drills.fromId(q.id);
    ok(back && JSON.stringify(back) === JSON.stringify(q), `${kind} seed ${s}: fromId must give the same question`);
    const kept = Drills.fromId(q.id, { [q.id]: q.drill.params });
    ok(kept && kept.stem === q.stem && kept.key === q.key, `${kind} seed ${s}: kept numbers must give the same question`);
    ok(Drills.GROUP_OF[kind] === q.drill.group && q.drill.kind === kind && q.drill.seed === s, `${kind}: drill info`);
    ok(/^[a-z-]+--[a-z-]+$/.test(q.topicId) && q.topicId === q.topic && q.categoryId === q.topicId.split("--")[0], `${kind}: topic link`);
    ok(Array.isArray(q.learningPointIds) && q.learningPointIds.length >= 1 && q.learningPointIds.every(l => /--p\d\d$/.test(l) && l.startsWith(q.topicId + "--")), `${kind}: learning point ids`);
    ok(q.difficulty >= 1 && q.difficulty <= 5, `${kind}: difficulty`);
    ok(typeof q.stem === "string" && q.stem.length > 20 && !/NaN|undefined|null|\[object/.test(q.stem + q.rationale + (q.worked || []).join(" ")), `${kind} seed ${s}: no NaN/undefined in the text`);
    ok(Array.isArray(q.worked) && q.worked.length >= 2 && /^Answer: /.test(q.worked[q.worked.length - (q.type === "numeric" ? 1 : 1)]) || kind === "lab-flag" || kind === "lab-priority", `${kind}: worked solution has an answer line`);
    ok(q.rationale && q.rationale.length > 40, `${kind}: rationale`);
  }
  ok(ids.size === N, `${kind}: ${N} different ids`);
  const stems = new Set(all[kind].map(q => q.stem + "|" + (q.options || []).join("|")));
  ok(stems.size > ({ "lab-signs": 20, abg: 600, "dose-tabs": 120, "dose-peds": 400, "lab-flag": 400, "lab-priority": 1500, "dose-units": 300, "dose-liquid": 250, "dose-flow": 250, "dose-drip": 150, "dose-recon": 250 }[kind] || 700), `${kind}: enough different questions (${stems.size} different in ${N})`);
}
ok(Drills.fromId("drill-nonsense-1") === null && Drills.fromId("q-something") === null && !Drills.isDrillId("q-a-b"), "fromId ignores other ids");

/* ---------- 2. dosage ---------- */
const DOSAGE = KINDS.filter(k => k.startsWith("dose-") && k !== "dose-peds");
const KEY_BOUNDS = { "dose-tabs": [0.5, 4], "dose-liquid": [0.5, 25], "dose-flow": [10, 500], "dose-drip": [8, 150], "dose-recon": [0.5, 5000], "dose-units": [0.2, 80], "dose-weight": [0.4, 1000] };
const UNITS_OK = { "dose-tabs": ["tablets", "capsules"], "dose-liquid": ["mL"], "dose-flow": ["mL/hr"], "dose-drip": ["gtt/min"], "dose-recon": ["mg/mL", "mL", "mcg/mL"], "dose-units": ["mL", "mL/hr", "units"], "dose-weight": ["mg", "mL"] };
const RULE = { 0: "Round to the nearest whole number.", 1: "Round to the nearest tenth.", 2: "Round to the nearest hundredth." };
const WT_RATE = { acetaminophen: [15, 4, 40], ibuprofen: [10, 6, 40], cefazolin: [25, 5, 40], vancomycin: [15, 5, 45], ondansetron: [0.15, 8, 26], amoxicillin: [30, 6, 40], enoxaparin: [1, 50, 120] }; // mg per kg and the child's / client's kg range for each drug (this file's own table)
const PEDS_RANGE = { acetaminophen: [10, 15, "dose"], ibuprofen: [5, 10, "dose"], amoxicillin: [20, 40, "day"], ondansetron: [0.1, 0.15, "dose"] };
const WT_MAX = { acetaminophen: 750, ibuprofen: 400, cefazolin: 1000, vancomycin: 750, ondansetron: 4, amoxicillin: 500, enoxaparin: 120 };

/* the exact answer, worked out again from the numbers printed in the stem */
function independent(kind, stem) {
  const m = re => { const r = re.exec(stem); if (!r) throw new Error(`cannot read the stem of ${kind}: ${stem}`); return r; };
  if (kind === "dose-tabs") {
    const o = m(/orders [a-z ]+? ([\d.]+) (mg|mcg) by mouth/), s = m(/supplies [a-z ]+? ([\d,.]+) (mg|mcg) (?:tablets|capsules)/);
    const ordMcg = o[2] === "mg" ? num(o[1]) * 1000 : num(o[1]), strMcg = s[2] === "mg" ? num(s[1]) * 1000 : num(s[1]);
    return ordMcg / strMcg;
  }
  if (kind === "dose-liquid") {
    const o = m(/Ordered: [a-z ]+? ([\d.,]+) mg by mouth/), a = /([\d.,]+) mg\/mL/.exec(stem), b = /([\d.,]+) mg per ([\d.]+) mL/.exec(stem);
    const perMl = a ? num(a[1]) : num(b[1]) / num(b[2]);
    return num(o[1]) / perMl;
  }
  if (kind === "dose-weight") {
    const w = m(/weighs ([\d.]+) (kg|lb)/), kg = w[2] === "lb" ? num(w[1]) / 2.2 : num(w[1]);
    const rr = m(/The order is [a-z]+ ([\d.]+) mg\/kg(\/day)?/), rate = num(rr[1]);
    let dose = rate * kg; if (rr[2]) dose /= 3;
    const av = /Available: [a-z]+ ([\d,]+) mg per ([\d.]+) mL/.exec(stem);
    return av ? dose / (num(av[1]) / num(av[2])) : dose;
  }
  if (kind === "dose-flow") {
    const v = m(/infusion of ([\d,]+) mL/), mins = timeMin(stem); return num(v[1]) / (mins / 60);
  }
  if (kind === "dose-drip") {
    const v = m(/IV of ([\d,]+) mL/), df = m(/drop factor of (\d+) gtt\/mL/); return num(v[1]) * num(df[1]) / timeMin(stem);
  }
  if (kind === "dose-recon") {
    let r;
    if ((r = /contains ([\d,]+) mg of antibiotic powder.* which makes ([\d.]+) mL of solution/.exec(stem))) return num(r[1]) / num(r[2]);
    if ((r = /The order is ([\d,]+) mg IV\. The reconstituted vial is labelled ([\d.]+) mg\/mL/.exec(stem))) return num(r[1]) / num(r[2]);
    r = m(/prepares ([\d.]+) mg of a drug in ([\d.]+) mL/); return num(r[1]) * 1000 / num(r[2]);
  }
  if (kind === "dose-units") {
    let r;
    if ((r = /heparin ([\d,]+) units subcutaneously\. The vial is labelled ([\d,]+) units\/mL/.exec(stem))) return num(r[1]) / num(r[2]);
    if ((r = /bag contains ([\d,]+) units in (\d+) mL\. The order is ([\d,]+) units\/hr/.exec(stem))) return num(r[3]) / (num(r[1]) / num(r[2]));
    if ((r = /weighs (\d+) kg\. The order is a heparin infusion at (\d+) units\/kg\/hr\. The bag contains ([\d,]+) units in (\d+) mL/.exec(stem))) return num(r[1]) * num(r[2]) / (num(r[3]) / num(r[4]));
    if ((r = /weighs (\d+) kg\. The order is a regular insulin infusion at ([\d.]+) units\/kg\/hr\. The bag contains (\d+) units of regular insulin in (\d+) mL/.exec(stem))) return num(r[1]) * num(r[2]) / (num(r[3]) / num(r[4]));
    r = m(/receive (\d+) units of regular insulin and (\d+) units of NPH/); return num(r[1]) + num(r[2]);
  }
  throw new Error("no independent formula for " + kind);
}
function timeMin(stem) {
  const t = /over (?:(\d+) hours?)?\s*(?:(\d+) minutes)?(?: on| by)/.exec(stem); if (!t) throw new Error("cannot read the time: " + stem);
  return (t[1] ? num(t[1]) * 60 : 0) + (t[2] ? num(t[2]) : 0);
}

let earlyRoundDiffers = 0, lbQuestions = 0;
for (const kind of DOSAGE) {
  const seenUnits = new Set(), decs = new Set();
  for (const q of all[kind]) {
    const tag = `${kind} ${q.id}`;
    ok(q.type === "numeric", `${tag}: numeric`);
    // the answer: independent re-computation, rounded once, at the end
    const exact = independent(kind, q.stem), want = rnd(exact, q.rounding.decimals);
    ok(near(exact, q.drill.exact, 1e-9), `${tag}: exact answer ${q.drill.exact} vs independent ${exact}`);
    ok(want === q.key, `${tag}: key ${q.key} vs independent ${want}`);
    ok(q.key > 0 && q.drill.exact > 0 && Number.isFinite(q.key), `${tag}: dose or rate must be above zero`);
    const [lo, hi] = KEY_BOUNDS[kind]; ok(q.key >= lo && q.key <= hi, `${tag}: answer ${q.key} ${q.unit} is outside the realistic limits ${lo}–${hi}`);
    // generator's own limits too
    if (kind !== "dose-weight" && kind !== "dose-recon" && kind !== "dose-units") { const L = Drills.LIMITS[kind].key; ok(q.key >= L[0] && q.key <= L[1], `${tag}: outside the generator's own limits`); }
    // units and rounding text
    ok(UNITS_OK[kind].includes(q.unit), `${tag}: unit label ${q.unit}`); seenUnits.add(q.unit); decs.add(q.rounding.decimals);
    ok(q.rounding.rule === RULE[q.rounding.decimals] && q.stem.includes(q.rounding.rule), `${tag}: the rounding rule must be in the stem`);
    ok(q.stem.endsWith("Do not round until the final answer."), `${tag}: stem says not to round early`);
    ok(/ (mg|mcg|mL|units|tablets?|capsules?|kg|lb|gtt|hours?|minutes)\b/.test(q.stem), `${tag}: the stem gives units`);
    ok(near(q.key * 1, Number(q.key.toFixed(q.rounding.decimals))), `${tag}: key has no more decimals than the rule`);
    ok(!calc.onBoundary(q.drill.exact, q.rounding.decimals), `${tag}: exact answer sits on a rounding boundary`);
    // steps re-run with tests/calc.js: every value, every "show" line, the result
    let run; try { run = calc.runCalc(q.calc); } catch (e) { ok(false, `${tag}: calc does not run: ${e.message}`); continue; }
    ok(run.steps.length === q.calc.steps.length && run.steps.every((s, i) => near(s.value, q.calc.steps[i].value, 1e-9) && s.show === q.calc.steps[i].show), `${tag}: step values or working text differ from tests/calc.js`);
    ok(near(run.scope[q.calc.result], q.drill.exact, 1e-9) && rnd(run.scope[q.calc.result], q.rounding.decimals) === q.key, `${tag}: calc result differs from the key`);
    ok(q.calc.steps.every(s => s.value > 0), `${tag}: a step is zero or negative`);
    // rounding only at the end: no step is rounded (steps hold full precision), and the key is the only rounded number
    ok(q.calc.steps.slice(0, -1).every(s => s.value === calc.evalExpr(s.expr, Object.assign({}, q.calc.inputs, Object.fromEntries(q.calc.steps.filter(x => x !== s).map(x => [x.name, x.value]))))), `${tag}: intermediate step is not at full precision`);
    // common errors never equal the key
    ok(q.commonErrors.every(e => rnd(e.value, q.rounding.decimals) !== q.key && e.value > 0 && e.why.length > 5), `${tag}: a common error equals the key`);
    ok(q.worked[q.worked.length - 1].startsWith(`Answer: ${q.key >= 1000 ? String(q.key).replace(/\B(?=(\d{3})+(?!\d))/g, ",") : q.key} ${q.unit}`), `${tag}: the answer line differs from the key`);
    ok(q.worked.length >= 2, `${tag}: worked solution has steps`);
    // review flags
    if (kind === "dose-weight" || q.id.length && /heparin infusion at 18|insulin infusion at 0\.1/.test(q.stem)) ok(q.needsReview === true && q.reviewKind === "regional" && /Canada|US|provincial/i.test(q.rationale), `${tag}: teaching doses are flagged regional`);
    // dose-weight: weight and max-dose limits per drug
    if (kind === "dose-weight") {
      const drug = /order is ([a-z]+) /.exec(q.stem)[1], w = /weighs ([\d.]+) (kg|lb)/.exec(q.stem), kg = w[2] === "lb" ? num(w[1]) / 2.2 : num(w[1]);
      ok(WT_MAX[drug] && kg > 0 && kg <= 125 && kg >= 4, `${tag}: weight ${w[0]} out of range`);
      const wr = WT_RATE[drug], rate = num(/order is [a-z]+ ([\d.]+) mg\/kg/.exec(q.stem)[1]);
      ok(rate === wr[0] && kg >= wr[1] - 0.3 && kg <= wr[2] + 0.3, `${tag}: ${drug} ${rate} mg/kg for ${kg.toFixed(1)} kg is outside the table (${wr})`);
      const mg = q.unit === "mg" ? q.key : null; if (mg !== null) ok(mg <= WT_MAX[drug] * 1.001, `${tag}: ${mg} mg is above the usual maximum single dose ${WT_MAX[drug]} mg for ${drug}`);
      const gl = Drills.LIMITS["dose-weight"]; ok(gl.maxDoseMg[drug] === WT_MAX[drug], `${tag}: generator max dose for ${drug}`);
      if (w[2] === "lb") { lbQuestions++; const rate = num(/mg\/kg/.exec(q.stem) ? /order is [a-z]+ ([\d.]+) mg/.exec(q.stem)[1] : 0); const early = independent(kind, q.stem.replace(/weighs ([\d.]+) lb/, (x, v) => `weighs ${rnd(num(v) / 2.2, 1)} kg`)); if (rnd(early, q.rounding.decimals) !== q.key) earlyRoundDiffers++; void rate; }
    }
    // concentration questions keep realistic strengths
    if (kind === "dose-recon" && /concentration of the solution in mg\/mL/.test(q.stem)) ok(q.key >= 20 && q.key <= 500, `${tag}: reconstituted concentration ${q.key} mg/mL`);
    if (kind === "dose-units" && q.unit === "mL/hr") ok(q.key >= 3 && q.key <= 60, `${tag}: infusion rate ${q.key} mL/hr`);
    if (kind === "dose-units" && q.unit === "mL") ok(q.key >= 0.2 && q.key <= 2, `${tag}: subcutaneous heparin volume ${q.key} mL`);
    if (kind === "dose-tabs") ok(/tablet|capsule/.test(q.unit) && (q.unit === "capsules" ? Number.isInteger(q.key) : (q.key * 2) % 1 === 0), `${tag}: whole or half tablets only`);
    if (kind === "dose-drip") ok([10, 15, 20, 60].includes(num(/drop factor of (\d+)/.exec(q.stem)[1])), `${tag}: drop factor`);
  }
  if (kind === "dose-drip") { const dfs = new Set(all[kind].map(q => num(/drop factor of (\d+)/.exec(q.stem)[1]))); ok([10, 15, 20, 60].every(d => dfs.has(d)), "dose-drip: all four drop factors appear"); }
  if (kind === "dose-tabs") ok(seenUnits.has("tablets") && seenUnits.has("capsules"), "dose-tabs: tablets and capsules both appear");
  if (kind === "dose-weight") { ok(seenUnits.has("mg") && seenUnits.has("mL"), "dose-weight: mg and mL answers appear"); ok(lbQuestions > 300, "dose-weight: lb questions appear"); ok(earlyRoundDiffers > 20, "dose-weight: rounding the weight early would change the answer in some questions (that is why the stem says do not round early)"); }
  if (kind === "dose-units") ok(["mL", "mL/hr", "units"].every(u => seenUnits.has(u)), "dose-units: all answer kinds appear");
  if (kind === "dose-recon") ok(["mg/mL", "mL", "mcg/mL"].every(u => seenUnits.has(u)), "dose-recon: all three kinds appear");
  if (kind === "dose-liquid" || kind === "dose-weight" || kind === "dose-flow") ok(decs.size >= 2, `${kind}: more than one rounding place appears`);
}
{ // all three rounding places are used in the dosage drills
  const d = new Set(); DOSAGE.forEach(k => all[k].forEach(q => d.add(q.rounding.decimals))); ok(d.has(0) && d.has(1) && d.has(2), "dosage: whole, tenth and hundredth all appear");
}

/* ---------- 2b. pediatric safe-dose check ---------- */
{
  let yes = 0, no = 0, hi = 0, lo = 0;
  for (const q of all["dose-peds"]) {
    const tag = q.id, st = q.stem;
    const w = /weighs ([\d.]+) (kg|lb)/.exec(st), kg = w[2] === "lb" ? num(w[1]) / 2.2 : num(w[1]);
    const ord = num(/orders [a-z]+ ([\d.]+) mg/.exec(st)[1]);
    const rg = /range for [a-z]+ is ([\d.]+)–([\d.]+) mg\/kg\/(dose|day)(?: divided into (\d+) doses)?/.exec(st);
    const div = rg[3] === "day" ? num(rg[4]) : 1, loD = num(rg[1]) * kg / div, hiD = num(rg[2]) * kg / div;
    const safe = ord >= loD && ord <= hiD, text = q.options[q.key];
    ok(q.type === "mcq" && q.options.length === 2 && q.optionRationales.length === 2, `${tag}: two options`);
    ok(text.startsWith(safe ? "Yes" : "No"), `${tag}: key says "${text}" but the independent check says ${safe ? "safe" : "not safe"} (ordered ${ord}, range ${loD.toFixed(2)}–${hiD.toFixed(2)})`);
    const pr = PEDS_RANGE[/orders ([a-z]+) /.exec(st)[1]]; ok(pr && num(rg[1]) === pr[0] && num(rg[2]) === pr[1] && rg[3] === pr[2], `${tag}: stated range ${rg[1]}–${rg[2]} per ${rg[3]} is not the table range ${pr}`);
    ok(Math.abs(ord - loD) > 0.03 * (hiD - loD) && Math.abs(ord - hiD) > 0.03 * (hiD - loD), `${tag}: the order is too close to a limit`);
    ok(ord > 0 && kg >= 5 && kg <= 45, `${tag}: weight or dose out of range`);
    ok(/the range|safe range/i.test(st) && /mg\/kg/.test(st), `${tag}: the range is shown`);
    ok(q.drill.exact === safe, `${tag}: drill.exact`);
    ok(q.worked.some(l => /^Safe (daily )?range/.test(l)) && q.needsReview && q.reviewKind === "regional", `${tag}: worked range and regional flag`);
    safe ? yes++ : no++; if (!safe) (ord > hiD ? hi++ : lo++);
  }
  ok(yes > 700 && no > 500 && hi > 200 && lo > 200, `dose-peds: balance of yes (${yes}) / no (${no}); too high ${hi}; too low ${lo}`);
}

/* ---------- 3. ABG: a hand-written table of 30 cases, independent of the generator ---------- */
const ABG_TABLE = [
  [7.40, 40, 24, "normal"], [7.36, 36, 23, "normal"], [7.44, 44, 25, "normal"],
  [7.30, 60, 24, "respiratory acidosis, uncompensated"], [7.25, 70, 23, "respiratory acidosis, uncompensated"],
  [7.31, 62, 30, "respiratory acidosis, partially compensated"], [7.28, 75, 32, "respiratory acidosis, partially compensated"],
  [7.38, 58, 33, "respiratory acidosis, fully compensated"], [7.37, 52, 29, "respiratory acidosis, fully compensated"],
  [7.50, 28, 24, "respiratory alkalosis, uncompensated"], [7.55, 22, 25, "respiratory alkalosis, uncompensated"],
  [7.49, 28, 19, "respiratory alkalosis, partially compensated"], [7.52, 25, 18, "respiratory alkalosis, partially compensated"],
  [7.43, 28, 19, "respiratory alkalosis, fully compensated"], [7.42, 30, 20, "respiratory alkalosis, fully compensated"],
  [7.25, 40, 15, "metabolic acidosis, uncompensated"], [7.15, 38, 10, "metabolic acidosis, uncompensated"],
  [7.30, 30, 14, "metabolic acidosis, partially compensated"], [7.22, 24, 9, "metabolic acidosis, partially compensated"],
  [7.37, 30, 17, "metabolic acidosis, fully compensated"], [7.38, 28, 16, "metabolic acidosis, fully compensated"],
  [7.52, 40, 34, "metabolic alkalosis, uncompensated"], [7.58, 38, 38, "metabolic alkalosis, uncompensated"],
  [7.50, 52, 36, "metabolic alkalosis, partially compensated"], [7.48, 50, 32, "metabolic alkalosis, partially compensated"],
  [7.43, 50, 33, "metabolic alkalosis, fully compensated"],
  [7.28, 55, 17, "mixed respiratory and metabolic acidosis"], [7.52, 28, 32, "mixed respiratory and metabolic alkalosis"],
  [7.41, 30, 20, "respiratory alkalosis, fully compensated"], [7.39, 30, 17, "metabolic acidosis, fully compensated"], [7.41, 52, 32, "metabolic alkalosis, fully compensated"], [7.39, 52, 31, "respiratory acidosis, fully compensated"],
  [7.40, 55, 24, "cannot be interpreted"], [7.30, 40, 24, "cannot be interpreted"]
];
ok(ABG_TABLE.length >= 30, "ABG table has at least 30 cases");
for (const [pH, co2, hc, want] of ABG_TABLE) {
  const got = Drills.classifyAbg(pH, co2, hc);
  ok(got.label === want, `ABG classifier for pH ${pH}, PaCO2 ${co2}, HCO3 ${hc}: "${got.label}", hand-written table says "${want}"`);
  const t = interp.abgInterpret({ pH, paco2: co2, hco3: hc });
  ok(t.invalid ? got.label === "cannot be interpreted" : t.label === got.label, `ABG classifier vs tests/interpret.js for ${pH}/${co2}/${hc}`);
}
{
  const labels = new Set(); let nonNormal = 0;
  for (const q of all.abg) {
    const m = /pH ([\d.]+), PaCO₂ (\d+) mmHg \[([\d.]+) kPa\], HCO₃⁻ (\d+) mmol\/L/.exec(q.stem), tag = q.id;
    ok(!!m, `${tag}: numbers in the stem`); if (!m) continue;
    const pH = Number(m[1]), co2 = Number(m[2]), hc = Number(m[4]);
    ok(near(Number(m[3]), co2 / 7.5, 0.02) || Math.abs(Number(m[3]) - co2 / 7.5) < 0.06, `${tag}: kPa conversion`);
    ok(pH >= 6.9 && pH <= 7.7 && co2 >= 15 && co2 <= 100 && hc >= 5 && hc <= 45, `${tag}: ABG values out of the realistic limits`);
    const want = (interp.abgInterpret({ pH, paco2: co2, hco3: hc }).label) || "cannot be interpreted";
    ok(q.options[q.key].toLowerCase() === want, `${tag}: key "${q.options[q.key]}" vs tests/interpret.js "${want}"`);
    ok(want !== "cannot be interpreted" && !interp.abgInterpret({ pH, paco2: co2, hco3: hc }).invalid, `${tag}: a generated set must be interpretable`);
    ok(new Set(q.options.map(o => o.toLowerCase())).size === 4 && q.options.length === 4 && q.optionRationales.length === 4 && q.optionRationales.every(r => r.length > 20), `${tag}: four different options with a reason each`);
    ok(/Tic-tac-toe/.test(q.worked.join(" ")) && /Step 1, pH/.test(q.worked[0]), `${tag}: tic-tac-toe and pH step in the explanation`);
    if (want !== "normal") { nonNormal++; ok(/ROME/.test(q.worked.join(" ")) && /Step 3|compensated/.test(q.worked.join(" ")), `${tag}: ROME and compensation steps`); ok(q.notes && q.notes[0] && /Likely causes/.test(q.notes[0].text) && /What the nurse does/.test(q.notes[0].text), `${tag}: causes and nurse actions`); ok(q.needsReview === true && q.reviewKind === "clinical", `${tag}: flagged for clinical check`); }
    else ok(!q.needsReview, `${tag}: a normal gas needs no clinical flag`);
    labels.add(want);
  }
  ok(labels.size === 13, `ABG: all 13 categories appear (${labels.size})`);
  ok(nonNormal > 1500, "ABG: mostly abnormal gases");
}

/* ---------- 4. lab values ---------- */
const FACTOR = { sodium: 1, potassium: 1, chloride: 1, bicarbonate: 1, calcium: 4.008, magnesium: 2.431, glucose: 18.016, urea: 2.801, creatinine: 1 / 88.4, hemoglobin: 0.1, wbc: 1, platelets: 1, inr: 1, lactate: 9.01, albumin: 0.1 };
const CRIT = { sodium: [120, 160], potassium: [2.5, 6.0], bicarbonate: [10, null], calcium: [1.75, 3.25], magnesium: [0.4, 2.0], glucose: [2.8, 27.8], creatinine: [null, 400], hemoglobin: [70, null], wbc: [2.0, 30], platelets: [20, null], inr: [null, 4.5], lactate: [null, 4.0] }; // this file's own list of critical limits (teaching values)
const SI_NAME = { sodium: "sodium", potassium: "potassium", chloride: "chloride", bicarbonate: "bicarbonate", calcium: "total calcium", magnesium: "magnesium", glucose: "fasting glucose", urea: "urea (BUN)", creatinine: "creatinine", hemoglobin: "hemoglobin", wbc: "white blood cell count", platelets: "platelets", inr: "INR", lactate: "lactate", albumin: "albumin" };
const NAME_TO_LAB = Object.fromEntries(Object.entries(SI_NAME).map(([k, v]) => [v, k]));
const labFromStem = s => { const m = /A client's (.+?) result is /.exec(s); return NAME_TO_LAB[m[1]]; };
const labOfOption = o => { const nm = Object.keys(NAME_TO_LAB).find(n => o.toLowerCase().startsWith(n.toLowerCase())); return NAME_TO_LAB[nm]; };
{ // lab names and units must exist in the reference tables
  for (const lab of Object.keys(FACTOR)) { ok(!!interp.LAB_RANGES[lab] || lab === "inr", `tests/interpret.js has ${lab}`); ok(Drills.LAB_REF[lab] && near(Drills.LAB_REF[lab].f, FACTOR[lab], 0.01), `${lab}: conversion factor ${Drills.LAB_REF[lab] && Drills.LAB_REF[lab].f} vs ${FACTOR[lab]}`); const r = interp.LAB_RANGES[lab]; if (r) ok(Drills.LAB_REF[lab].lo === r[0] && Drills.LAB_REF[lab].hi === r[1] && Drills.LAB_REF[lab].si === r[2], `${lab}: range and unit match tests/interpret.js`); }
  const cards = JSON.parse(fs.readFileSync(path.join(root, "data", "reference.json"), "utf8")).labs;
  // flashcard ranges (US units), turned into SI with this file's own factors; every "normal" band must sit inside the card range, every low/high band outside
  const CARD = { sodium: ["lab-sodium", 135, 145], potassium: ["lab-potassium", 3.5, 5.0], calcium: ["lab-calcium", 9.0, 10.5], magnesium: ["lab-magnesium", 1.3 * 0.5, 2.1 * 0.5], glucose: ["lab-glucose-fasting", 3.9, 5.6], urea: ["lab-bun", 10, 20], creatinine: ["lab-creatinine", 0.6, 1.2], hemoglobin: ["lab-hemoglobin", 12, 18], wbc: ["lab-wbc", 5, 10], platelets: ["lab-platelets", 150, 400], inr: ["lab-inr", 0.8, 1.1] };
  for (const [lab, [id, lo, hi]] of Object.entries(CARD)) {
    ok(cards.some(c => c.id === id), `flashcard ${id} exists`);
    const siLo = ["calcium", "urea", "creatinine", "hemoglobin"].includes(lab) ? lo / FACTOR[lab] : lo, siHi = ["calcium", "urea", "creatinine", "hemoglobin"].includes(lab) ? hi / FACTOR[lab] : hi;
    // (magnesium card range is in mEq/L: 1 mmol/L = 2 mEq/L, which is what the 0.5 above does)
    const b = Drills.LAB_REF[lab].b;
    ok(b.normal[0] >= siLo * 0.97 && b.normal[1] <= siHi * 1.03, `${lab}: normal band ${b.normal} is outside the flashcard range ${siLo.toFixed(2)}–${siHi.toFixed(2)}`);
    for (const k of ["low", "high", "critLow", "critHigh"]) if (b[k]) ok(b[k][1] < siLo * 1.02 && k.endsWith("ow") || b[k][0] > siHi * 0.98 && /igh/.test(k), `${lab}: ${k} band ${b[k]} is inside the flashcard range ${siLo.toFixed(2)}–${siHi.toFixed(2)}`);
  }
}
{
  const seen = { low: 0, normal: 0, high: 0 }, labsSeen = new Set(); let usChecked = 0;
  for (const q of all["lab-flag"]) {
    const tag = q.id, lab = labFromStem(q.stem); ok(!!lab, `${tag}: lab name in the stem`); if (!lab) continue;
    const si = Drills.LAB_REF[lab] && q.drill.params.si; ok(q.drill.params.lab === lab, `${tag}: lab`);
    const f = interp.labFlag(lab === "inr" ? "inr" : lab, si);
    ok(!f.invalid, `${tag}: value too close to a limit: ${f.invalid}`);
    ok(f.flag && q.options[q.key].toLowerCase() === f.flag, `${tag}: key ${q.options[q.key]} vs tests/interpret.js ${f.flag}`);
    ok(q.options.join() === "Low,Normal,High", `${tag}: options`);
    ok(new RegExp(String(si).replace(".", "\\.") + (Drills.LAB_REF[lab].si ? " " + Drills.LAB_REF[lab].si.replace(/[×⁹]/g, m => "\\" + m) : "")).test(q.stem.replace(/[×]/g, "×")), `${tag}: SI value and unit in the stem`);
    // US version, computed from the same source value
    const us = Drills.rebuild(q, { units: "us" });
    ok(us.key === q.key && us.id === q.id && us.options.join() === q.options.join(), `${tag}: the unit toggle must not change the answer`);
    const wantUs = rnd(si * FACTOR[lab], Drills.LAB_REF[lab].ud), shown = /result is ([\d.]+)/.exec(us.stem);
    ok(Math.abs(Number(shown[1]) - wantUs) <= Math.max(0.011, 0.012 * Math.abs(wantUs)), `${tag}: US value ${shown[1]} vs independent ${wantUs}`);
    ok(us.stem.includes(Drills.LAB_REF[lab].us || "(the client is not taking"), `${tag}: US unit in the stem`); usChecked++;
    ok(/\[/.test(q.worked[1]) || Drills.LAB_REF[lab].si === Drills.LAB_REF[lab].us, `${tag}: worked line shows both units`);
    ok(/Canadian labs report SI units/.test(q.worked.join(" ")), `${tag}: the SI / US note`);
    seen[f.flag]++; labsSeen.add(lab);
  }
  ok(seen.low > 300 && seen.normal > 300 && seen.high > 300, `lab-flag: low/normal/high all appear (${JSON.stringify(seen)})`);
  ok(labsSeen.size === Object.keys(Drills.LAB_REF).length, "lab-flag: every lab appears");
  ok(usChecked === N, "lab-flag: all converted");
}
{
  const posCount = [0, 0, 0, 0];
  for (const q of all["lab-priority"]) {
    const tag = q.id, labs = q.options.map(labOfOption);
    ok(labs.every(Boolean) && new Set(labs).size === 4, `${tag}: four different labs`);
    const sevOf = (lab, si) => { const c = CRIT[lab]; if (c && ((c[0] !== null && si < c[0]) || (c[1] !== null && si > c[1]))) return 2; const r = interp.LAB_RANGES[lab]; return si < r[0] || si > r[1] ? 1 : 0; };
    const sev = q.drill.params.items.map(it => sevOf(it.lab, it.si));
    ok(q.drill.params.items.every((it, i) => it.lab === labs[i]), `${tag}: options match the numbers`);
    ok(sev.filter(s => s === 2).length === 1 && sev[q.key] === 2, `${tag}: exactly one critical result (${sev}), and it is the key`);
    ok(q.drill.params.items.every(it => { const f = interp.labFlag(it.lab, it.si); return !f.invalid || it.lab === "inr"; }), `${tag}: no ambiguous value`);
    const us = Drills.rebuild(q, { units: "us" }); ok(us.key === q.key && us.options.join() !== q.options.join() || us.options.every((o, i) => o === q.options[i]), `${tag}: unit toggle keeps the key`);
    ok(q.needsReview && q.reviewKind === "regional" && /Critical/.test(q.worked.join(" ")), `${tag}: regional flag for critical limits`);
    ok(q.optionRationales.every(r => r.length > 25), `${tag}: a reason for every option`);
    posCount[q.key]++;
  }
  ok(posCount.every(c => c / N < 0.4), `lab-priority: answer position balance ${posCount}`);
}
{
  const cnt = {}; const signSeen = new Set(), owner = {};
  for (const e of Drills.SIGNS) for (const s of e.signs) { ok(!owner[s], `sign text used twice: ${s}`); owner[s] = `${e.lab}-${e.dir}`; }
  const LABELS = { "potassium-high": "Hyperkalemia", "potassium-low": "Hypokalemia", "sodium-high": "Hypernatremia", "sodium-low": "Hyponatremia", "calcium-high": "Hypercalcemia", "calcium-low": "Hypocalcemia", "magnesium-high": "Hypermagnesemia", "magnesium-low": "Hypomagnesemia" };
  for (const q of all["lab-signs"]) {
    const m = /^A client has (.+)\. Which electrolyte imbalance is most likely\?$/.exec(q.stem); ok(!!m, `${q.id}: stem`); if (!m) continue;
    const want = owner[m[1]]; ok(!!want, `${q.id}: sign text not in the table`);
    ok(q.options[q.key].startsWith(LABELS[want]), `${q.id}: key ${q.options[q.key]} vs ${want}`);
    ok(new Set(q.options).size === 4 && q.optionRationales.length === 4, `${q.id}: four different options`);
    ok(q.needsReview && q.reviewKind === "clinical", `${q.id}: flagged for clinical check`);
    signSeen.add(m[1]); cnt[q.key] = (cnt[q.key] || 0) + 1;
  }
  ok(signSeen.size === Object.values(owner).length, `lab-signs: every sign text appears (${signSeen.size}/${Object.values(owner).length})`);
  ok(Object.values(cnt).every(c => c / N < 0.4), `lab-signs: answer position balance ${JSON.stringify(cnt)}`);
}

/* ---------- 5. answer positions ---------- */
for (const kind of ["abg", "lab-flag", "dose-peds"]) {
  const k = all[kind][0].options.length, c = new Array(k).fill(0); all[kind].forEach(q => c[q.key]++);
  ok(c.every(x => x / N < (k === 2 ? 0.6 : 0.4)), `${kind}: answer position balance ${c}`);
}
{ const lens = all.abg.filter(q => q.options[q.key].length >= Math.max(...q.options.map(o => o.length))).length / N; ok(lens < 0.7, `abg: the right answer is not always the longest (${(lens * 100).toFixed(0)}%)`); }

/* ---------- 6. misc ---------- */
{
  // limits table exists for the dosage kinds
  for (const k of ["dose-tabs", "dose-liquid", "dose-flow", "dose-drip", "dose-recon", "dose-units", "dose-weight", "abg"]) ok(!!Drills.LIMITS[k], `LIMITS has ${k}`);
  // the generator never uses eval or Function
  const src = fs.readFileSync(path.join(root, "js", "drillgen.js"), "utf8");
  ok(!/\beval\s*\(|new Function|\bFunction\s*\(/.test(src), "drillgen.js must not use eval or Function");
  ok(!/Math\.random/.test(src.replace(/const newSeed[^\n]*/, "")), "only newSeed uses Math.random");
  ok(typeof Drills.newSeed() === "number", "newSeed");
  // plain English: no leftover template marks
  for (const kind of KINDS) for (const q of all[kind].slice(0, 300)) ok(!/\$\{|\{\d\}|\bundefined\b/.test(JSON.stringify(q)), `${q.id}: template leftovers`);
}

console.log(`${checks} checks (${N} questions for each of ${KINDS.length} drill kinds = ${N * KINDS.length} questions)`);
if (fails) { console.log(`\n${fails} FAILED:`); for (const m of failMsgs) console.log("  - " + m); process.exit(1); }
console.log("All drill tests passed.");
