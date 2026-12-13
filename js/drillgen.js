/* Practice drills: question generators. PURE logic (no screen code, no saved data), so tests/test-drills.js can run thousands of questions in Node.

   Nothing here is a typed answer key: every key is COMPUTED from the generated numbers
     - dosage: the steps are small arithmetic expressions ("weightLb / 2.2") evaluated by a tiny safe evaluator (no eval, no Function);
       the answer is rounded ONLY at the end, to the place the question states (whole number, tenth or hundredth);
     - ABG: classifyAbg(pH, PaCO2, HCO3) decides the answer (steps: pH, then which value matches, then compensation);
     - labs: flagOf / severity compare the value with the reference table below.
   Each question is built from its parameters alone (build), and the parameters come from a seeded random generator, so the id
   "drill-<kind>-<seed>" always gives the same question. Questions come out in the same shape as the question bank (numeric / mcq), plus
   `worked` (the worked solution, line by line) and `drill` ({kind, seed, params, group}); that is what lets the quiz screen, My mistakes,
   spaced review, the weakness score and "Report a problem" work on them without special cases.
   Teaching numbers (doses, ranges, critical values) are practice values: the questions say so and are flagged for review where they matter. */
const Drills = (() => {
  /* ---------- seeded random numbers and small helpers ---------- */
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const ri = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  const pick = (r, a) => a[Math.floor(r() * a.length)];
  const shuffle = (r, a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const roundTo = (x, d) => Number(Math.round(Number(x + "e" + d)) + "e-" + d);                       // half up, same as the question bank
  const onBoundary = (x, d) => { const y = x * 10 ** d; return Math.abs((y - Math.floor(y)) - 0.5) < 1e-6; }; // an exact answer on a rounding boundary is not asked
  const fmtNum = v => String(Number(Number(v).toFixed(4)));                                             // working text, as tests/calc.js
  const comma = n => (Number.isInteger(n) && Math.abs(n) >= 1000) ? String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",") : String(n);
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  /* A tiny evaluator for + - * / ( ), numbers and names. Nothing else can run. */
  function evalExpr(expr, scope) {
    const t = expr.match(/\d+(?:\.\d+)?|[A-Za-z_]\w*|[()+\-*/]/g) || []; let i = 0;
    const peek = () => t[i], next = () => t[i++];
    function factor() { const x = next(); if (x === "(") { const v = sum(); if (next() !== ")") throw new Error("missing )"); return v; } if (x === "-") return -factor(); if (x !== undefined && /^\d/.test(x)) return +x; if (x !== undefined && Object.prototype.hasOwnProperty.call(scope, x)) return scope[x]; throw new Error("unknown name " + x + " in " + expr); }
    function prod() { let v = factor(); while (peek() === "*" || peek() === "/") v = next() === "*" ? v * factor() : v / factor(); return v; }
    function sum() { let v = prod(); while (peek() === "+" || peek() === "-") v = next() === "+" ? v + prod() : v - prod(); return v; }
    const v = sum(); if (i !== t.length) throw new Error("cannot read " + expr); return v;
  }
  const showOf = (expr, scope, value) => expr.replace(/[A-Za-z_]\w*/g, n => fmtNum(scope[n])).replace(/\*/g, "×").replace(/\//g, "÷").replace(/\s+/g, " ").trim() + " = " + fmtNum(value);
  const ruleOf = d => d === 0 ? "Round to the nearest whole number." : d === 1 ? "Round to the nearest tenth." : "Round to the nearest hundredth.";
  const placeOf = d => d === 0 ? "the nearest whole number" : d === 1 ? "the nearest tenth" : "the nearest hundredth";

  /* ---------- what each drill is about (syllabus topics) ---------- */
  const T_DOSE = "pharmacological-parenteral--dosage-calculations", T_IV = "pharmacological-parenteral--parenteral-intravenous-therapies", T_LAB = "reduction-risk-potential--laboratory-values", T_FLUID = "physiological-adaptation--fluid-and-electrolyte-imbalances", T_MEDADM = "pharmacological-parenteral--medication-administration";
  const GROUPS = [
    { id: "dosage", name: "Dosage calculations", about: "Type the number, like the real exam. Different numbers every time, with the worked solution after each answer.", kinds: ["dose-tabs", "dose-liquid", "dose-weight", "dose-flow", "dose-drip", "dose-recon", "dose-units", "dose-peds"] },
    { id: "abg", name: "Blood gases (ABG)", about: "Read pH, PaCO₂ and HCO₃⁻: acidosis or alkalosis, respiratory or metabolic, and compensation.", kinds: ["abg"] },
    { id: "labs", name: "Lab values", about: "Low, normal or high? Which result needs action first? Which electrolyte matches the signs?", kinds: ["lab-flag", "lab-priority", "lab-signs"] }
  ];
  const KIND_NAME = { "dose-tabs": "Tablets and capsules", "dose-liquid": "Oral liquid volume", "dose-weight": "Dose by body weight", "dose-flow": "IV flow rate (mL/hr)", "dose-drip": "IV drip rate (gtt/min)", "dose-recon": "Concentration and reconstitution", "dose-units": "Heparin and insulin", "dose-peds": "Is the child's dose safe?", abg: "ABG interpretation", "lab-flag": "Low, normal or high?", "lab-priority": "Which result first?", "lab-signs": "Electrolyte and signs" };
  const GROUP_OF = Object.fromEntries(GROUPS.flatMap(g => g.kinds.map(k => [k, g.id])));

  /* The part every question has. o: {seed, topic, lp[], sec[], d, cj, stem} */
  function skeleton(kind, p, o) {
    return { id: `drill-${kind}-${o.seed.toString(36)}`, categoryId: o.topic.split("--")[0], topicId: o.topic, topic: o.topic, secondaryTopicIds: o.sec || [], learningPointIds: o.lp.map(n => `${o.topic}--p${String(n).padStart(2, "0")}`),
      cjStep: o.cj || null, integratedProcess: "nursing-process", difficulty: o.d, stem: o.stem, drill: { kind, seed: o.seed, params: p, group: GROUP_OF[kind] } };
  }

  /* ---------- numeric (dosage) questions ----------
     spec: {topic, lp, sec, d, stem, unit, decimals, formula, inputs, steps: [{name, label, expr}], result, errors: [{expr, why}], worked: v => [lines], regional, limits: {key: [lo, hi]}, shown: [numbers in the stem]}
     Returns null when the exact answer is not usable (zero, negative, on a rounding boundary), so the generator tries other numbers. */
  function numericQ(kind, p, o, spec) {
    const scope = Object.assign({}, spec.inputs), steps = [];
    for (const s of spec.steps) { const value = evalExpr(s.expr, scope); if (!Number.isFinite(value) || value <= 0) return null; steps.push({ name: s.name, label: s.label, expr: s.expr, value, show: showOf(s.expr, scope, value) }); scope[s.name] = value; }
    const exact = scope[spec.result], key = roundTo(exact, spec.decimals);
    if (onBoundary(exact, spec.decimals) || !(key > 0)) return null;
    const lim = spec.limits && spec.limits.key; if (lim && (key < lim[0] || key > lim[1])) return null;
    const errors = [];
    (spec.errors || []).forEach(e => { try { const v = Number(evalExpr(e.expr, scope).toFixed(6)); if (Number.isFinite(v) && v > 0 && roundTo(v, spec.decimals) !== key && !onBoundary(v, spec.decimals) && !errors.some(x => roundTo(x.value, spec.decimals) === roundTo(v, spec.decimals))) errors.push({ expr: e.expr, value: v, why: e.why }); } catch (err) { /* an error expression that does not apply is left out */ } });
    const q = skeleton(kind, p, Object.assign({}, o, { topic: spec.topic, lp: spec.lp, sec: spec.sec, d: spec.d, stem: `${spec.stem} ${ruleOf(spec.decimals)} Do not round until the final answer.` }));
    const finalLine = `Answer: ${comma(key)} ${spec.unit}, rounded to ${placeOf(spec.decimals)}.`;
    q.type = "numeric"; q.unit = spec.unit; q.key = key; q.rounding = { decimals: spec.decimals, rule: ruleOf(spec.decimals) };
    q.calc = { formula: spec.formula, inputs: spec.inputs, steps, result: spec.result }; q.commonErrors = errors;
    q.worked = spec.worked(scope).concat([finalLine]);
    q.rationale = "Worked solution. " + q.worked.join(" ") + (spec.regional ? " Dose ranges and product strengths differ between formularies in Canada and the US: these are practice numbers, so check the drug reference or the pharmacy." : "");
    q.needsReview = !!spec.regional; if (spec.regional) { q.reviewKind = "regional"; q.reviewNote = "Teaching dose ranges and strengths: check them against the drug reference used in Canada."; }
    q.drill.exact = exact; q.drill.shown = spec.shown || [];
    return q;
  }

  /* ---------- 1. tablets and capsules per dose ---------- */
  const TAB_DRUGS = [
    { n: "furosemide", f: "tablet", s: [20, 40, 80], su: "mg", o: [20, 40, 60, 80, 120], ks: [0.5, 1, 1.5, 2, 2.5, 3] },
    { n: "metoprolol tartrate", f: "tablet", s: [25, 50, 100], su: "mg", o: [25, 50, 75, 100, 150, 200], ks: [0.5, 1, 1.5, 2, 3] },
    { n: "lisinopril", f: "tablet", s: [5, 10, 20, 40], su: "mg", o: [5, 10, 15, 20, 30, 40], ks: [0.5, 1, 1.5, 2, 3] },
    { n: "atorvastatin", f: "tablet", s: [10, 20, 40, 80], su: "mg", o: [10, 20, 40, 60, 80], ks: [1, 1.5, 2, 3] },
    { n: "prednisone", f: "tablet", s: [5, 10, 20, 50], su: "mg", o: [5, 10, 15, 20, 30, 40, 60, 100], ks: [0.5, 1, 1.5, 2, 3, 4] },
    { n: "amoxicillin", f: "capsule", s: [250, 500], su: "mg", o: [250, 500, 750, 1000], ks: [1, 2, 3, 4] },
    { n: "cephalexin", f: "capsule", s: [250, 500], su: "mg", o: [250, 500, 750, 1000], ks: [1, 2, 3, 4] },
    { n: "gabapentin", f: "capsule", s: [100, 300, 400], su: "mg", o: [100, 200, 300, 400, 600, 800], ks: [1, 2, 3, 4] },
    { n: "amlodipine", f: "tablet", s: [2.5, 5, 10], su: "mg", o: [2.5, 5, 7.5, 10, 15, 20], ks: [0.5, 1, 1.5, 2, 3] },
    { n: "losartan", f: "tablet", s: [25, 50, 100], su: "mg", o: [25, 50, 75, 100, 150, 200], ks: [0.5, 1, 1.5, 2, 3] },
    { n: "spironolactone", f: "tablet", s: [25, 50, 100], su: "mg", o: [25, 50, 75, 100, 150, 200], ks: [0.5, 1, 1.5, 2, 3] },
    { n: "sertraline", f: "tablet", s: [25, 50, 100], su: "mg", o: [25, 50, 75, 100, 150, 200], ks: [0.5, 1, 1.5, 2, 3] },
    { n: "hydrochlorothiazide", f: "tablet", s: [12.5, 25, 50], su: "mg", o: [12.5, 25, 37.5, 50, 75, 100], ks: [0.5, 1, 1.5, 2, 3] },
    { n: "levetiracetam", f: "tablet", s: [250, 500, 750], su: "mg", o: [250, 500, 750, 1000, 1250, 1500], ks: [0.5, 1, 1.5, 2, 3] },
    { n: "digoxin", f: "tablet", s: [125, 250], su: "mcg", conv: true, o: [0.125, 0.25, 0.375], ks: [1, 1.5, 2, 3] },        // ordered in mg, supplied in mcg
    { n: "levothyroxine", f: "tablet", s: [25, 50, 75, 100, 125, 150], su: "mcg", conv: true, o: [0.05, 0.075, 0.1, 0.125, 0.15, 0.2], ks: [0.5, 1, 1.5, 2, 3] }
  ];
  const TAB_LIMITS = { key: [0.5, 4] };
  function paramsTabs(r) {
    for (let i = 0; i < 400; i++) {
      const di = ri(r, 0, TAB_DRUGS.length - 1), d = TAB_DRUGS[di], s = pick(r, d.s), k = pick(r, d.ks), base = s * k, ord = d.conv ? roundTo(base / 1000, 4) : base;
      if (d.o.some(x => Math.abs(x - ord) < 1e-9)) return { di, ord, s };
    }
    return { di: 0, ord: 40, s: 20 };
  }
  function buildTabs(p, o) {
    const d = TAB_DRUGS[p.di], plural = d.f + "s", ou = d.conv ? "mg" : d.su, dec = d.f === "capsule" ? 0 : 1;
    const inputs = { ordered: p.ord, strength: p.s }, steps = [];
    if (d.conv) { inputs.mcgPerMg = 1000; steps.push({ name: "orderedMcg", label: "Ordered dose in mcg", expr: "ordered * mcgPerMg" }); }
    steps.push({ name: "count", label: `Number of ${plural} per dose`, expr: (d.conv ? "orderedMcg" : "ordered") + " / strength" });
    return numericQ("dose-tabs", p, o, { topic: T_DOSE, lp: [1], d: d.conv ? 3 : 2, unit: plural, decimals: dec, formula: "ordered dose ÷ strength of one " + d.f, inputs, steps, result: "count", limits: TAB_LIMITS, shown: [p.ord, p.s],
      stem: `The prescriber orders ${d.n} ${p.ord} ${ou} by mouth. The pharmacy supplies ${d.n} ${p.s} ${d.su} ${plural}. How many ${plural} will you give for one dose?`,
      errors: d.conv ? [{ expr: "ordered / strength", why: "forget to change mg to mcg first" }, { expr: "strength / orderedMcg", why: "turn the fraction upside down" }] : [{ expr: "strength / ordered", why: "turn the fraction upside down" }],
      worked: v => (d.conv ? [`Change mg to mcg: ${p.ord} mg × 1,000 mcg ⁄ 1 mg = ${fmtNum(v.orderedMcg)} mcg.`, `${fmtNum(v.orderedMcg)} mcg × 1 ${d.f} ⁄ ${p.s} mcg = ${fmtNum(v.count)} ${plural}.`] : [`${p.ord} mg × 1 ${d.f} ⁄ ${p.s} mg = ${fmtNum(v.count)} ${plural}.`]) });
  }

  /* ---------- 2. oral liquid volume ---------- */
  const range = (lo, hi, st) => { const a = []; for (let x = lo; x <= hi + 1e-9; x += st) a.push(Math.round(x * 1000) / 1000); return a; };
  const LIQ_DRUGS = [
    { n: "amoxicillin oral suspension", c: [[125, 5], [250, 5]], o: range(100, 500, 25) },
    { n: "acetaminophen oral suspension", c: [[160, 5]], o: range(60, 480, 10) },
    { n: "ibuprofen oral suspension", c: [[100, 5]], o: range(50, 300, 10) },
    { n: "cephalexin oral suspension", c: [[125, 5], [250, 5]], o: range(125, 500, 25) },
    { n: "prednisolone oral solution", c: [[15, 5]], o: range(5, 60, 5) },
    { n: "furosemide oral solution", c: [[10, 1]], o: range(10, 80, 5) }
  ];
  const LIQ_LIMITS = { key: [0.5, 25] };
  function paramsLiquid(r) {
    for (;;) { const di = ri(r, 0, LIQ_DRUGS.length - 1), d = LIQ_DRUGS[di], c = pick(r, d.c), ord = pick(r, d.o), v = ord / (c[0] / c[1]); if (v >= 0.8 && v <= 20) return { di, ord, mg: c[0], ml: c[1], dec: r() < 0.5 ? 1 : 2 }; }
  }
  function buildLiquid(p, o) {
    const d = LIQ_DRUGS[p.di], label = p.ml === 1 ? `${p.mg} mg/mL` : `${p.mg} mg per ${p.ml} mL`;
    return numericQ("dose-liquid", p, o, { topic: T_DOSE, lp: [1], d: 2, unit: "mL", decimals: p.dec, formula: "ordered dose ÷ (mg ÷ mL of the label)", inputs: { ordered: p.ord, mg: p.mg, ml: p.ml }, shown: [p.ord, p.mg, p.ml], limits: LIQ_LIMITS,
      steps: [{ name: "perMl", label: "Strength in mg per 1 mL", expr: "mg / ml" }, { name: "volume", label: "Volume to give in mL", expr: "ordered / perMl" }], result: "volume",
      stem: `Ordered: ${d.n.replace(" oral suspension", "").replace(" oral solution", "")} ${p.ord} mg by mouth. Available: ${d.n}, ${label}. How many mL will you give?`,
      errors: [{ expr: "ordered * perMl", why: "multiply instead of divide" }, { expr: "mg * ml / ordered", why: "turn the fraction upside down" }],
      worked: v => [`Strength: ${p.mg} mg ⁄ ${p.ml} mL = ${fmtNum(v.perMl)} mg per mL.`, `${p.ord} mg × 1 mL ⁄ ${fmtNum(v.perMl)} mg = ${fmtNum(v.volume)} mL.`] });
  }

  /* ---------- 3. dose by body weight (kg or lb) ---------- */
  const WT_DRUGS = [
    { n: "acetaminophen", rate: 15, ru: "mg/kg/dose", per: "dose", w: [4, 40], conc: [160, 5], max: 750, route: "by mouth" },
    { n: "ibuprofen", rate: 10, ru: "mg/kg/dose", per: "dose", w: [6, 40], conc: [100, 5], max: 400, route: "by mouth" },
    { n: "cefazolin", rate: 25, ru: "mg/kg/dose", per: "dose", w: [5, 40], conc: null, max: 1000, route: "IV" },
    { n: "vancomycin", rate: 15, ru: "mg/kg/dose", per: "dose", w: [5, 45], conc: null, max: 750, route: "IV" },
    { n: "ondansetron", rate: 0.15, ru: "mg/kg/dose", per: "dose", w: [8, 26], conc: null, max: 4, route: "IV" },
    { n: "amoxicillin", rate: 30, ru: "mg/kg/day, divided every 8 hours", per: "day", doses: 3, w: [6, 40], conc: [250, 5], max: 500, route: "by mouth" },
    { n: "enoxaparin", rate: 1, ru: "mg/kg every 12 hours", per: "dose", w: [50, 120], conc: null, max: 120, route: "subcutaneously", adult: true }
  ];
  const WT_LIMITS = { key: [0.4, 600] };
  function paramsWeight(r) {
    const di = ri(r, 0, WT_DRUGS.length - 1), d = WT_DRUGS[di], lb = r() < 0.5, kgLo = d.w[0], kgHi = d.w[1];
    let w; if (lb) { w = roundTo(ri(r, Math.round(kgLo * 2.2 * 2), Math.round(kgHi * 2.2 * 2)) / 2, 1); } else w = d.adult ? ri(r, kgLo, kgHi) : roundTo(ri(r, kgLo * 2, kgHi * 2) / 2, 1);
    const askMl = !!d.conc && r() < 0.6;
    return { di, w, wu: lb ? "lb" : "kg", ask: askMl ? "mL" : "mg", dec: askMl ? (r() < 0.5 ? 1 : 2) : (d.n === "ondansetron" ? 2 : (d.adult ? 0 : (r() < 0.5 ? 0 : 1))) };
  }
  function buildWeight(p, o) {
    const d = WT_DRUGS[p.di], lb = p.wu === "lb", inputs = {}, steps = [];
    if (lb) { inputs.weightLb = p.w; inputs.lbPerKg = 2.2; steps.push({ name: "kg", label: "Weight in kg", expr: "weightLb / lbPerKg" }); } else inputs.kg = p.w;
    inputs.rate = d.rate;
    if (d.per === "day") { inputs.doses = d.doses; steps.push({ name: "dailyMg", label: "Total daily dose in mg", expr: "rate * kg" }, { name: "doseMg", label: "Dose in mg", expr: "dailyMg / doses" }); }
    else steps.push({ name: "doseMg", label: "Dose in mg", expr: "rate * kg" });
    if (p.ask === "mL") { inputs.mg = d.conc[0]; inputs.ml = d.conc[1]; steps.push({ name: "perMl", label: "Strength in mg per 1 mL", expr: "mg / ml" }, { name: "volume", label: "Volume to give in mL", expr: "doseMg / perMl" }); }
    const result = p.ask === "mL" ? "volume" : "doseMg", wtext = lb ? `${p.w} lb (use 1 kg = 2.2 lb)` : `${p.w} kg`;
    const rateText = `${d.rate} ${d.ru}`;
    const errors = [];
    if (lb) { errors.push({ expr: (d.per === "day" ? "rate * weightLb / doses" : "rate * weightLb") + (p.ask === "mL" ? " / perMl" : ""), why: "forget to change lb to kg" }, { expr: (d.per === "day" ? "rate * weightLb * lbPerKg / doses" : "rate * weightLb * lbPerKg") + (p.ask === "mL" ? " / perMl" : ""), why: "multiply by 2.2 instead of dividing to change lb to kg" }); }
    if (d.per === "day") errors.push({ expr: "dailyMg" + (p.ask === "mL" ? " / perMl" : ""), why: "give the whole daily amount as one dose" });
    if (lb) { const kgR = roundTo(p.w / 2.2, 1); errors.push({ expr: `${kgR} * rate${d.per === "day" ? " / doses" : ""}${p.ask === "mL" ? " / perMl" : ""}`, why: "round the weight to a tenth of a kg before the last step (do not round until the end)" }); }
    return numericQ("dose-weight", p, o, { topic: T_DOSE, lp: [1], d: lb ? 3 : 2, unit: p.ask, decimals: p.dec, formula: lb ? "kg = lb ÷ 2.2; dose = mg/kg × kg" + (d.per === "day" ? " ÷ doses" : "") + (p.ask === "mL" ? "; mL = dose ÷ (mg ÷ mL)" : "") : "dose = mg/kg × kg" + (d.per === "day" ? " ÷ doses" : "") + (p.ask === "mL" ? "; mL = dose ÷ (mg ÷ mL)" : ""),
      inputs, steps, result, regional: true, limits: { key: p.ask === "mL" ? [0.5, 25] : [d.rate * d.w[0] / (d.per === "day" ? d.doses : 1) * 0.95, d.max * 1.001] }, shown: [p.w, d.rate],
      stem: `${d.adult ? "A client" : "A child"} weighs ${wtext}. The order is ${d.n} ${rateText} ${d.route}.${p.ask === "mL" ? ` Available: ${d.n} ${d.conc[0]} mg per ${d.conc[1]} mL.` : ""} How many ${p.ask === "mL" ? "mL" : "mg"} will you give for ONE dose?`,
      errors, worked: v => {
        const w = [];
        if (lb) w.push(`Change lb to kg: ${p.w} lb × 1 kg ⁄ 2.2 lb = ${fmtNum(v.kg)} kg (do not round yet).`);
        if (d.per === "day") w.push(`Daily dose: ${fmtNum(v.kg)} kg × ${d.rate} mg ⁄ 1 kg = ${fmtNum(v.dailyMg)} mg per day.`, `One dose: ${fmtNum(v.dailyMg)} mg ÷ ${d.doses} doses = ${fmtNum(v.doseMg)} mg.`);
        else w.push(`Dose: ${fmtNum(lb ? v.kg : p.w)} kg × ${d.rate} mg ⁄ 1 kg = ${fmtNum(v.doseMg)} mg.`);
        if (p.ask === "mL") w.push(`Volume: ${fmtNum(v.doseMg)} mg × ${d.conc[1]} mL ⁄ ${d.conc[0]} mg = ${fmtNum(v.volume)} mL.`);
        return w;
      } });
  }

  /* ---------- 4. IV flow rate (mL/hr) ---------- */
  const FLOW_LIMITS = { key: [10, 500] };
  function paramsFlow(r) {
    if (r() < 0.45) { const vol = pick(r, [100, 150, 200, 250, 300, 400, 500, 600, 750, 1000, 1250, 1500, 2000]), h = pick(r, [3, 4, 5, 6, 8, 10, 12, 16, 24]); return { vol, h, m: 0, dec: r() < 0.25 ? 1 : 0 }; }
    const vol = pick(r, [50, 75, 100, 125, 150, 200, 250]), mins = pick(r, [20, 25, 30, 40, 45, 50, 60, 75, 90, 120]);
    return { vol, h: Math.floor(mins / 60), m: mins % 60, dec: r() < 0.3 ? 1 : 0 };
  }
  function buildFlow(p, o) {
    if (p.vol / ((p.h * 60 + p.m) / 60) < 10 || p.vol / ((p.h * 60 + p.m) / 60) > 500) return null;
    const t = p.h && p.m ? `${p.h} hour${p.h === 1 ? "" : "s"} ${p.m} minutes` : p.h ? `${p.h} hours` : `${p.m} minutes`;
    return numericQ("dose-flow", p, o, { topic: T_IV, lp: [3, 5], d: 2, unit: "mL/hr", decimals: p.dec, formula: "mL ÷ hours, with minutes changed to hours", inputs: { volume: p.vol, hours: p.h, minutes: p.m, minPerHour: 60 }, limits: FLOW_LIMITS, shown: [p.vol],
      steps: [{ name: "totalMin", label: "Total time in minutes", expr: "hours * minPerHour + minutes" }, { name: "rate", label: "Flow rate in mL/hr", expr: "volume * minPerHour / totalMin" }], result: "rate",
      stem: `An IV infusion of ${comma(p.vol)} mL is ordered to run over ${t} on an infusion pump. At what rate (mL/hr) will you set the pump?`,
      errors: [{ expr: "volume / totalMin", why: "leave the time in minutes (that is mL per minute, not mL per hour)" }, { expr: "volume / hours", why: "ignore the minutes" }],
      worked: v => [`Total time: ${p.h} h × 60 min ⁄ 1 h + ${p.m} min = ${fmtNum(v.totalMin)} min.`, `${comma(p.vol)} mL ⁄ ${fmtNum(v.totalMin)} min × 60 min ⁄ 1 hr = ${fmtNum(v.rate)} mL/hr.`] });
  }

  /* ---------- 5. IV drip rate (gtt/min) ---------- */
  const DRIP_LIMITS = { key: [8, 150] };
  function paramsDrip(r) {
    const df = pick(r, [10, 15, 20, 60]);
    if (df === 60) { const vol = pick(r, [50, 75, 100, 125, 150, 200]), mins = pick(r, [30, 45, 60, 75, 90, 120, 180]); return { vol, h: Math.floor(mins / 60), m: mins % 60, df }; }
    if (r() < 0.5) return { vol: pick(r, [250, 500, 750, 1000, 1500]), h: pick(r, [4, 5, 6, 8, 10, 12, 16]), m: 0, df };
    return { vol: pick(r, [50, 75, 100, 150, 200, 250]), h: 0, m: pick(r, [20, 25, 30, 40, 45, 60]), df };
  }
  function buildDrip(p, o) {
    if (!p.h && !p.m) return null;
    const t = p.h && p.m ? `${p.h} hour${p.h === 1 ? "" : "s"} ${p.m} minutes` : p.h ? `${p.h} hours` : `${p.m} minutes`;
    return numericQ("dose-drip", p, o, { topic: T_IV, lp: [3, 6], d: 3, unit: "gtt/min", decimals: 0, formula: "mL × drop factor ÷ minutes", inputs: { volume: p.vol, dropFactor: p.df, hours: p.h, minutes: p.m, minPerHour: 60 }, limits: DRIP_LIMITS, shown: [p.vol, p.df],
      steps: [{ name: "totalMin", label: "Total time in minutes", expr: "hours * minPerHour + minutes" }, { name: "gtt", label: "Drops per minute", expr: "volume * dropFactor / totalMin" }], result: "gtt",
      stem: `An IV of ${comma(p.vol)} mL is to infuse over ${t} by gravity. The tubing has a drop factor of ${p.df} gtt/mL. How many drops per minute will you set?`,
      errors: [{ expr: "volume / totalMin", why: "leave out the drop factor" }, { expr: "volume * dropFactor / hours", why: "use hours instead of minutes" }, { expr: "volume * minPerHour / totalMin", why: "work out the pump rate in mL/hr, not drops per minute" }],
      worked: v => [`Total time: ${p.h} h × 60 min ⁄ 1 h + ${p.m} min = ${fmtNum(v.totalMin)} min.`, `${comma(p.vol)} mL × ${p.df} gtt ⁄ 1 mL ÷ ${fmtNum(v.totalMin)} min = ${fmtNum(v.gtt)} gtt/min.`] });
  }

  /* ---------- 6. concentration and reconstitution ---------- */
  const RECON_LIMITS = { conc: [20, 500], vol: [0.5, 20] };
  function paramsRecon(r) {
    const sub = pick(r, ["a", "b", "c"]);
    if (sub === "a") { const vial = pick(r, [[250, [1, 2, 2.5, 5]], [500, [2, 2.5, 5, 10]], [1000, [3, 5, 10, 20]], [2000, [10, 20]]]), fin = pick(r, vial[1]), disp = pick(r, [0.4, 0.5, 0.6, 0.8]); return { sub, mg: vial[0], fin, add: roundTo(fin - disp, 1) }; }
    if (sub === "b") return { sub, conc: pick(r, [50, 100, 125, 200, 250]), ord: pick(r, range(100, 1500, 50)), dec: r() < 0.5 ? 1 : 2 };
    const pair = pick(r, [[50, 250], [400, 250], [5, 250], [25, 250], [100, 250], [250, 500], [2, 100], [10, 100]]); return { sub, mg: pair[0], ml: pair[1] };
  }
  function buildRecon(p, o) {
    if (p.sub === "a") return numericQ("dose-recon", p, o, { topic: T_DOSE, lp: [1], d: 3, unit: "mg/mL", decimals: 1, formula: "mg in the vial ÷ final volume in mL", inputs: { mg: p.mg, finalMl: p.fin }, limits: { key: RECON_LIMITS.conc }, shown: [p.mg, p.add, p.fin],
      steps: [{ name: "conc", label: "Concentration in mg/mL", expr: "mg / finalMl" }], result: "conc",
      stem: `A vial contains ${comma(p.mg)} mg of antibiotic powder. The label says to add ${p.add} mL of sterile diluent, which makes ${p.fin} mL of solution. What is the concentration of the solution in mg/mL?`,
      errors: [{ expr: "mg / " + p.add, why: "divide by the amount of diluent added instead of the final volume" }],
      worked: v => [`The powder is now dissolved in the FINAL volume of ${p.fin} mL (not just the ${p.add} mL of diluent added).`, `${comma(p.mg)} mg ⁄ ${p.fin} mL = ${fmtNum(v.conc)} mg/mL.`] });
    if (p.sub === "b") return numericQ("dose-recon", p, o, { topic: T_DOSE, lp: [1], d: 2, unit: "mL", decimals: p.dec, formula: "ordered dose ÷ concentration", inputs: { ordered: p.ord, conc: p.conc }, limits: { key: RECON_LIMITS.vol }, shown: [p.ord, p.conc],
      steps: [{ name: "volume", label: "Volume to draw up in mL", expr: "ordered / conc" }], result: "volume",
      stem: `The order is ${comma(p.ord)} mg IV. The reconstituted vial is labelled ${p.conc} mg/mL. How many mL will you draw up?`,
      errors: [{ expr: "ordered * conc", why: "multiply instead of divide" }, { expr: "conc / ordered", why: "turn the fraction upside down" }],
      worked: v => [`${comma(p.ord)} mg × 1 mL ⁄ ${p.conc} mg = ${fmtNum(v.volume)} mL.`] });
    return numericQ("dose-recon", p, o, { topic: T_DOSE, lp: [1], d: 3, unit: "mcg/mL", decimals: 0, formula: "mg × 1,000 mcg per mg ÷ mL", inputs: { mg: p.mg, ml: p.ml, mcgPerMg: 1000 }, limits: { key: [5, 5000] }, shown: [p.mg, p.ml],
      steps: [{ name: "mcg", label: "Total drug in mcg", expr: "mg * mcgPerMg" }, { name: "conc", label: "Concentration in mcg/mL", expr: "mcg / ml" }], result: "conc",
      stem: `The pharmacy prepares ${p.mg} mg of a drug in ${p.ml} mL of IV solution. What is the concentration in mcg/mL?`,
      errors: [{ expr: "mg / ml", why: "leave the answer in mg/mL instead of mcg/mL" }],
      worked: v => [`Change mg to mcg: ${p.mg} mg × 1,000 mcg ⁄ 1 mg = ${comma(v.mcg)} mcg.`, `${comma(v.mcg)} mcg ⁄ ${p.ml} mL = ${fmtNum(v.conc)} mcg/mL.`] });
  }

  /* ---------- 7. heparin and insulin (units) ---------- */
  const UNITS_LIMITS = { scMl: [0.2, 2], rate: [3, 60], units: [5, 80] };
  const BAGS = [[25000, 500], [25000, 250], [20000, 500]];
  function paramsUnits(r) {
    const sub = pick(r, ["h1", "h2", "h3", "i1", "i2"]);
    if (sub === "h1") { for (;;) { const units = pick(r, [2500, 5000, 7500, 10000]), perMl = pick(r, [1000, 5000, 10000]), v = units / perMl; if (v >= 0.2 && v <= 2) return { sub, units, perMl }; } }
    if (sub === "h2") { const bag = pick(r, BAGS), per = bag[0] / bag[1]; for (;;) { const ord = ri(r, 12, 40) * 50, v = ord / per; if (v >= 5 && v <= 50) return { sub, bag, ord }; } }
    if (sub === "h3") { const bag = pick(r, BAGS); return { sub, bag, kg: ri(r, 50, 120) }; }
    if (sub === "i1") return { sub, kg: ri(r, 40, 120) };
    return { sub, reg: ri(r, 2, 12), nph: ri(r, 10, 40) };
  }
  function buildUnits(p, o) {
    const hi = "Heparin and insulin are high-alert drugs: an independent double check is part of safe practice.";
    if (p.sub === "h1") return numericQ("dose-units", p, o, { topic: T_DOSE, lp: [1], sec: [T_MEDADM], d: 2, unit: "mL", decimals: 2, formula: "ordered units ÷ units per mL", inputs: { units: p.units, perMl: p.perMl }, limits: { key: UNITS_LIMITS.scMl }, shown: [p.units, p.perMl],
      steps: [{ name: "volume", label: "Volume to give in mL", expr: "units / perMl" }], result: "volume", stem: `The order is heparin ${comma(p.units)} units subcutaneously. The vial is labelled ${comma(p.perMl)} units/mL. How many mL will you give?`,
      errors: [{ expr: "units * perMl", why: "multiply instead of divide" }, { expr: "perMl / units", why: "turn the fraction upside down" }], worked: v => [`${comma(p.units)} units × 1 mL ⁄ ${comma(p.perMl)} units = ${fmtNum(v.volume)} mL.`, hi] });
    if (p.sub === "h2") return numericQ("dose-units", p, o, { topic: T_IV, lp: [3, 5], sec: [T_DOSE], d: 3, unit: "mL/hr", decimals: 1, formula: "units per hour ÷ units per mL", inputs: { bagUnits: p.bag[0], bagMl: p.bag[1], order: p.ord }, limits: { key: UNITS_LIMITS.rate }, shown: [p.bag[0], p.bag[1], p.ord],
      steps: [{ name: "perMl", label: "Units per mL in the bag", expr: "bagUnits / bagMl" }, { name: "rate", label: "Pump rate in mL/hr", expr: "order / perMl" }], result: "rate",
      stem: `A heparin infusion bag contains ${comma(p.bag[0])} units in ${p.bag[1]} mL. The order is ${comma(p.ord)} units/hr. At what rate (mL/hr) will you set the pump?`,
      errors: [{ expr: "order * perMl", why: "multiply instead of divide" }, { expr: "order / bagUnits", why: "forget to use the volume of the bag" }],
      worked: v => [`Concentration: ${comma(p.bag[0])} units ⁄ ${p.bag[1]} mL = ${fmtNum(v.perMl)} units per mL.`, `${comma(p.ord)} units ⁄ 1 hr × 1 mL ⁄ ${fmtNum(v.perMl)} units = ${fmtNum(v.rate)} mL/hr.`, hi] });
    if (p.sub === "h3") return numericQ("dose-units", p, o, { topic: T_IV, lp: [3, 5], sec: [T_DOSE], d: 4, unit: "mL/hr", decimals: 1, formula: "units/kg/hr × kg ÷ units per mL", inputs: { rate: 18, kg: p.kg, bagUnits: p.bag[0], bagMl: p.bag[1] }, limits: { key: UNITS_LIMITS.rate }, shown: [p.kg, p.bag[0], p.bag[1]],
      steps: [{ name: "unitsHr", label: "Units per hour", expr: "rate * kg" }, { name: "perMl", label: "Units per mL in the bag", expr: "bagUnits / bagMl" }, { name: "pump", label: "Pump rate in mL/hr", expr: "unitsHr / perMl" }], result: "pump",
      stem: `A client weighs ${p.kg} kg. The order is a heparin infusion at 18 units/kg/hr. The bag contains ${comma(p.bag[0])} units in ${p.bag[1]} mL. At what rate (mL/hr) will you set the pump?`,
      errors: [{ expr: "rate * kg", why: "stop at units per hour and forget to change it to mL/hr" }, { expr: "unitsHr * perMl", why: "multiply by the concentration instead of dividing" }],
      worked: v => [`Units per hour: ${p.kg} kg × 18 units ⁄ 1 kg ⁄ 1 hr = ${fmtNum(v.unitsHr)} units/hr.`, `Concentration: ${comma(p.bag[0])} units ⁄ ${p.bag[1]} mL = ${fmtNum(v.perMl)} units per mL.`, `${fmtNum(v.unitsHr)} units ⁄ 1 hr × 1 mL ⁄ ${fmtNum(v.perMl)} units = ${fmtNum(v.pump)} mL/hr.`, hi], regional: true });
    if (p.sub === "i1") return numericQ("dose-units", p, o, { topic: T_IV, lp: [3, 5], sec: [T_DOSE], d: 4, unit: "mL/hr", decimals: 1, formula: "units/kg/hr × kg ÷ units per mL", inputs: { rate: 0.1, kg: p.kg, bagUnits: 100, bagMl: 100 }, limits: { key: UNITS_LIMITS.rate }, shown: [p.kg],
      steps: [{ name: "unitsHr", label: "Units per hour", expr: "rate * kg" }, { name: "perMl", label: "Units per mL in the bag", expr: "bagUnits / bagMl" }, { name: "pump", label: "Pump rate in mL/hr", expr: "unitsHr / perMl" }], result: "pump",
      stem: `A client in diabetic ketoacidosis weighs ${p.kg} kg. The order is a regular insulin infusion at 0.1 units/kg/hr. The bag contains 100 units of regular insulin in 100 mL. At what rate (mL/hr) will you set the pump?`,
      errors: [{ expr: "rate * kg", why: "stop at units per hour (here the bag is 1 unit/mL, so check the units)" }, { expr: "unitsHr * perMl * 10", why: "make a decimal-point slip" }],
      worked: v => [`Units per hour: ${p.kg} kg × 0.1 units ⁄ 1 kg ⁄ 1 hr = ${fmtNum(v.unitsHr)} units/hr.`, `Concentration: 100 units ⁄ 100 mL = ${fmtNum(v.perMl)} unit per mL.`, `${fmtNum(v.unitsHr)} units ⁄ 1 hr × 1 mL ⁄ ${fmtNum(v.perMl)} unit = ${fmtNum(v.pump)} mL/hr.`, hi], regional: true });
    return numericQ("dose-units", p, o, { topic: T_DOSE, lp: [1], sec: [T_MEDADM], d: 2, unit: "units", decimals: 0, formula: "regular units + NPH units", inputs: { regular: p.reg, nph: p.nph }, limits: { key: UNITS_LIMITS.units }, shown: [p.reg, p.nph],
      steps: [{ name: "total", label: "Total units in the syringe", expr: "regular + nph" }], result: "total", stem: `A client is to receive ${p.reg} units of regular insulin and ${p.nph} units of NPH insulin at breakfast. You will mix both in one syringe. How many units will be in the syringe in total?`,
      errors: [{ expr: "nph - regular", why: "subtract instead of add" }], worked: v => [`${p.reg} units regular + ${p.nph} units NPH = ${fmtNum(v.total)} units.`, "Draw up the clear (regular) insulin first, then the cloudy (NPH) insulin. " + hi] });
  }

  /* ---------- 8. is the child's dose safe? (yes / no, with the range) ---------- */
  const PEDS = [
    { n: "acetaminophen", lo: 10, hi: 15, per: "dose", w: [5, 40], step: 5, route: "by mouth", freq: "every 6 hours" },
    { n: "ibuprofen", lo: 5, hi: 10, per: "dose", w: [6, 40], step: 5, route: "by mouth", freq: "every 8 hours" },
    { n: "amoxicillin", lo: 20, hi: 40, per: "day", doses: 3, w: [6, 40], step: 25, route: "by mouth", freq: "every 8 hours" },
    { n: "ondansetron", lo: 0.1, hi: 0.15, per: "dose", w: [10, 26], step: 0.1, route: "IV", freq: "once" }
  ];
  function paramsPeds(r) {
    const di = ri(r, 0, PEDS.length - 1), d = PEDS[di], lb = r() < 0.4, w = lb ? roundTo(ri(r, Math.round(d.w[0] * 2.2 * 2), Math.round(d.w[1] * 2.2 * 2)) / 2, 1) : ri(r, d.w[0], d.w[1]);
    const kg = lb ? w / 2.2 : w, div = d.per === "day" ? d.doses : 1, scen = pick(r, ["safe", "safe", "high", "low"]);
    const loD = d.lo * kg / div, hiD = d.hi * kg / div, width = hiD - loD;
    let target = scen === "safe" ? loD + width * (0.25 + r() * 0.5) : scen === "high" ? hiD * (1.25 + r() * 0.5) : loD * (0.4 + r() * 0.35);
    let ord = Math.max(d.step, roundTo(Math.round(target / d.step) * d.step, 2));
    return { di, w, wu: lb ? "lb" : "kg", ord, scen };
  }
  function buildPeds(p, o) {
    const d = PEDS[p.di], lb = p.wu === "lb", kg = lb ? p.w / 2.2 : p.w, div = d.per === "day" ? d.doses : 1;
    const loDose = d.lo * kg / div, hiDose = d.hi * kg / div, margin = 0.03 * (hiDose - loDose);
    if (p.ord <= 0 || Math.abs(p.ord - loDose) < margin || Math.abs(p.ord - hiDose) < margin) return null; // too close to a limit to be a fair question
    const safe = p.ord >= loDose && p.ord <= hiDose, r2 = rng(o.seed ^ 0x9e3779b9), order = shuffle(r2, [0, 1]);
    const opts = ["Yes, the ordered dose is safe", "No, the ordered dose is not safe"], texts = order.map(i => opts[i]), key = texts.indexOf(safe ? opts[0] : opts[1]);
    const rangeText = d.per === "day" ? `${d.lo}–${d.hi} mg/kg/day divided into ${d.doses} doses (${d.freq})` : `${d.lo}–${d.hi} mg/kg/dose`;
    const f1 = x => fmtNum(roundTo(x, 2));
    const worked = [];
    if (lb) worked.push(`Change lb to kg: ${p.w} lb × 1 kg ⁄ 2.2 lb = ${fmtNum(kg)} kg (do not round yet).`);
    if (d.per === "day") worked.push(`Safe daily range: ${f1(kg)} kg × ${d.lo} mg ⁄ 1 kg = ${f1(d.lo * kg)} mg/day to ${f1(kg)} kg × ${d.hi} mg ⁄ 1 kg = ${f1(d.hi * kg)} mg/day.`, `Per dose (÷ ${d.doses}): ${f1(loDose)} mg to ${f1(hiDose)} mg.`);
    else worked.push(`Safe range: ${f1(kg)} kg × ${d.lo} mg ⁄ 1 kg = ${f1(loDose)} mg to ${f1(kg)} kg × ${d.hi} mg ⁄ 1 kg = ${f1(hiDose)} mg per dose.`);
    worked.push(`Ordered dose: ${p.ord} mg. ${safe ? `It is between ${f1(loDose)} and ${f1(hiDose)} mg, so it is safe.` : p.ord > hiDose ? `It is above ${f1(hiDose)} mg, so it is too high: do not give it, and call the prescriber.` : `It is below ${f1(loDose)} mg, so it is too low (it may not work): check with the prescriber.`}`);
    worked.push(`Answer: ${safe ? "Yes, the dose is safe" : "No, the dose is not safe"} (safe range for this child: ${f1(loDose)}–${f1(hiDose)} mg per dose).`);
    const q = skeleton("dose-peds", p, Object.assign({}, o, { topic: T_DOSE, lp: [2], d: lb ? 4 : 3, stem: `A child weighs ${lb ? `${p.w} lb (use 1 kg = 2.2 lb)` : `${p.w} kg`}. The prescriber orders ${d.n} ${p.ord} mg ${d.route} ${d.freq}. The safe range for ${d.n} is ${rangeText}. Is the ordered dose safe?` }));
    q.type = "mcq"; q.options = texts; q.key = key;
    q.optionRationales = texts.map(t => t === opts[0] ? (safe ? `Correct: ${p.ord} mg is inside the child's safe range (${f1(loDose)}–${f1(hiDose)} mg per dose).` : `The ordered dose is outside the child's safe range (${f1(loDose)}–${f1(hiDose)} mg per dose), so it is not safe.`) : (safe ? `The ordered dose is inside the child's safe range (${f1(loDose)}–${f1(hiDose)} mg per dose), so it is safe.` : `Correct: ${p.ord} mg is ${p.ord > hiDose ? "above" : "below"} the child's safe range (${f1(loDose)}–${f1(hiDose)} mg per dose).`));
    q.worked = worked; q.rationale = "Worked solution. " + worked.join(" ") + " Dose ranges differ between formularies in Canada and the US: these are practice numbers, so check the drug reference or the pharmacy.";
    q.needsReview = true; q.reviewKind = "regional"; q.reviewNote = "Teaching dose ranges: check them against the drug reference used in Canada.";
    q.drill.exact = safe; q.drill.shown = [p.w, p.ord]; q.drill.range = [loDose, hiDose];
    return q;
  }

  /* ---------- ABG ---------- */
  /* Normal: pH 7.35–7.45, PaCO₂ 35–45 mmHg (4.7–6.0 kPa), HCO₃⁻ 22–26 mmol/L.
     Step 1 the pH: acidosis (<7.35), alkalosis (>7.45) or normal. Step 2 which value matches the pH (PaCO₂ = respiratory, HCO₃⁻ = metabolic).
     Step 3 compensation: the OTHER value has moved the opposite way; partly if the pH is still abnormal, fully if the pH is back in the normal range. */
  function classifyAbg(pH, paco2, hco3) {
    const phDir = pH < 7.35 ? "acid" : pH > 7.45 ? "alk" : "normal", co2 = paco2 > 45 ? "high" : paco2 < 35 ? "low" : "normal", hc = hco3 > 26 ? "high" : hco3 < 22 ? "low" : "normal";
    const mk = (primary, compensation) => ({ primary, compensation, label: compensation ? `${primary}, ${compensation}` : primary, phDir, co2, hc });
    if (phDir === "normal") {
      if (co2 === "normal" && hc === "normal") return mk("normal", "");
      const side = pH < 7.40 ? "acid" : "alk"; // a normal pH on the acid side of 7.40 means a compensated acidosis, on the alkaline side a compensated alkalosis
      if (side === "acid" && co2 === "high" && hc === "high") return mk("respiratory acidosis", "fully compensated");
      if (side === "acid" && co2 === "low" && hc === "low") return mk("metabolic acidosis", "fully compensated");
      if (side === "alk" && co2 === "low" && hc === "low") return mk("respiratory alkalosis", "fully compensated");
      if (side === "alk" && co2 === "high" && hc === "high") return mk("metabolic alkalosis", "fully compensated");
      return mk("cannot be interpreted", "");
    }
    const kind = phDir === "acid" ? "acidosis" : "alkalosis", respMatch = phDir === "acid" ? co2 === "high" : co2 === "low", metMatch = phDir === "acid" ? hc === "low" : hc === "high";
    if (respMatch && metMatch) return mk(`mixed respiratory and metabolic ${kind}`, "");
    if (respMatch) return mk(`respiratory ${kind}`, (phDir === "acid" ? hc === "high" : hc === "low") ? "partially compensated" : "uncompensated");
    if (metMatch) return mk(`metabolic ${kind}`, (phDir === "acid" ? co2 === "low" : co2 === "high") ? "partially compensated" : "uncompensated");
    return mk("cannot be interpreted", "");
  }
  const ABG_CATS = [
    { id: "normal", label: "normal", p: [[7.38, 7.42], [38, 42], [23, 25]] },
    { id: "ra-u", label: "respiratory acidosis, uncompensated", p: [[7.20, 7.32], [50, 85], [23, 25]] },
    { id: "ra-p", label: "respiratory acidosis, partially compensated", p: [[7.25, 7.33], [52, 85], [28, 34]] },
    { id: "ra-f", label: "respiratory acidosis, fully compensated", p: [[7.36, 7.39], [50, 75], [29, 36]] },
    { id: "rk-u", label: "respiratory alkalosis, uncompensated", p: [[7.48, 7.62], [18, 31], [23, 25]] },
    { id: "rk-p", label: "respiratory alkalosis, partially compensated", p: [[7.47, 7.55], [20, 31], [16, 20]] },
    { id: "rk-f", label: "respiratory alkalosis, fully compensated", p: [[7.41, 7.44], [22, 31], [17, 20]] },
    { id: "ma-u", label: "metabolic acidosis, uncompensated", p: [[7.10, 7.32], [38, 42], [8, 19]] },
    { id: "ma-p", label: "metabolic acidosis, partially compensated", p: [[7.18, 7.33], [20, 31], [8, 19]] },
    { id: "ma-f", label: "metabolic acidosis, fully compensated", p: [[7.36, 7.39], [24, 31], [14, 19]] },
    { id: "mk-u", label: "metabolic alkalosis, uncompensated", p: [[7.48, 7.60], [38, 42], [30, 42]] },
    { id: "mk-p", label: "metabolic alkalosis, partially compensated", p: [[7.47, 7.55], [48, 60], [30, 42]] },
    { id: "mk-f", label: "metabolic alkalosis, fully compensated", p: [[7.41, 7.44], [48, 60], [29, 38]] }
  ];
  const ABG_LIMITS = { pH: [6.9, 7.7], paco2: [15, 100], hco3: [5, 45] };
  const ABG_CAUSES = {
    "respiratory acidosis": "Likely causes: breathing too little (hypoventilation), such as a COPD exacerbation, an overdose of opioids or sedatives, weak breathing muscles, or a blocked airway. What the nurse does: check the airway and breathing, raise the head of the bed, give oxygen as ordered (carefully in COPD), call the provider, be ready for breathing support, and avoid sedatives.",
    "respiratory alkalosis": "Likely causes: breathing too fast (hyperventilation), such as anxiety or panic, pain, fever, low oxygen, early sepsis, or a ventilator set too high. What the nurse does: stay with the client, coach slow breathing, treat pain, fever or anxiety as ordered, check oxygen levels, and call the provider.",
    "metabolic acidosis": "Likely causes: diabetic ketoacidosis, kidney failure, severe diarrhea, lactic acidosis (shock, sepsis), or an aspirin overdose. What the nurse does: monitor vital signs, glucose and potassium, give IV fluids and insulin as ordered, expect fast deep breathing (the lungs trying to compensate), and call the provider.",
    "metabolic alkalosis": "Likely causes: vomiting or nasogastric suction, diuretics, or too much antacid or bicarbonate. What the nurse does: watch for tingling and muscle twitching, check potassium and calcium, give IV fluids as ordered, review diuretics and antacids with the provider, and call the provider."
  };
  const phText = (pH, f) => pH < 7.35 ? `pH ${pH.toFixed(2)} is below 7.35 → acidosis` : pH > 7.45 ? `pH ${pH.toFixed(2)} is above 7.45 → alkalosis` : `pH ${pH.toFixed(2)} is within 7.35–7.45 (normal)`;
  const kpa = mmHg => (mmHg / 7.5).toFixed(1);
  function paramsAbg(r) {
    const cat = pick(r, ABG_CATS), v = cat.p.map(b => b[0] + r() * (b[1] - b[0]));
    return { cat: cat.id, pH: roundTo(v[0], 2), paco2: Math.round(v[1]), hco3: Math.round(v[2]) };
  }
  function buildAbg(p, o) {
    const cat = ABG_CATS.find(c => c.id === p.cat), cl = classifyAbg(p.pH, p.paco2, p.hco3);
    if (cl.label !== cat.label) return null; // the classifier must agree with the category the numbers were made for
    const r2 = rng(o.seed ^ 0x51ed270b), others = shuffle(r2, ABG_CATS.filter(c => c.id !== cat.id));
    // distractors: one that differs only in compensation, one with the opposite acid-base direction, one other
    const sameType = others.find(c => c.label.split(",")[0] === cl.primary && cl.compensation), opposite = others.find(c => c.id !== (sameType && sameType.id) && /acidosis/.test(cl.primary) !== /acidosis/.test(c.label) && c.id !== "normal");
    const chosen = [sameType, opposite].filter(Boolean); others.forEach(c => { if (chosen.length < 3 && !chosen.includes(c)) chosen.push(c); });
    const optCats = shuffle(r2, [cat].concat(chosen.slice(0, 3))), options = optCats.map(c => cap(c.label)), key = optCats.indexOf(cat);
    const co2Word = cl.co2 === "high" ? "high" : cl.co2 === "low" ? "low" : "normal", hcWord = cl.hc === "high" ? "high" : cl.hc === "low" ? "low" : "normal";
    const arrow = d => d === "high" ? "↑" : d === "low" ? "↓" : "normal";
    const worked = [`Step 1, pH: ${phText(p.pH)}.`, `Step 2, the other values: PaCO₂ ${p.paco2} mmHg is ${co2Word} (normal 35–45) and HCO₃⁻ ${p.hco3} mmol/L is ${hcWord} (normal 22–26).`,
      `Tic-tac-toe: pH ${cl.phDir === "normal" ? "normal" : cl.phDir === "acid" ? "acid" : "alkaline"} | PaCO₂ ${co2Word === "high" ? "acid" : co2Word === "low" ? "alkaline" : "normal"} | HCO₃⁻ ${hcWord === "high" ? "alkaline" : hcWord === "low" ? "acid" : "normal"}.`];
    if (cl.primary === "normal") worked.push("All three values are in range, so the blood gas is normal.");
    else {
      const resp = /^respiratory/.test(cl.primary), main = resp ? "PaCO₂" : "HCO₃⁻";
      if (cl.compensation === "fully compensated") {
        const why = { "respiratory acidosis": "the high PaCO₂ (acid) is the cause, and the kidneys have compensated by holding extra HCO₃⁻ (base)", "metabolic acidosis": "the low HCO₃⁻ (acid) is the cause, and the lungs have compensated by blowing off CO₂", "respiratory alkalosis": "the low PaCO₂ (base) is the cause, and the kidneys have compensated by letting HCO₃⁻ fall", "metabolic alkalosis": "the high HCO₃⁻ (base) is the cause, and the lungs have compensated by holding on to CO₂" }[cl.primary];
        worked.push(`The pH is back in the normal range, but PaCO₂ and HCO₃⁻ are both abnormal, so the body has compensated. The pH sits on the ${p.pH < 7.40 ? "acid" : "alkaline"} side of 7.40, so the original problem was ${p.pH < 7.40 ? "an acidosis" : "an alkalosis"}: ${why}.`, `ROME: ${resp ? "Respiratory = pH and PaCO₂ in Opposite directions" : "Metabolic = pH and HCO₃⁻ in the same (Equal) direction"} → ${cl.primary}.`);
      }
      else worked.push(`ROME (Respiratory Opposite, Metabolic Equal): the pH is ${cl.phDir === "acid" ? "down" : "up"} and ${main} is ${resp ? (cl.co2 === "high" ? "up" : "down") : (cl.hc === "low" ? "down" : "up")}. ${resp ? "They go in OPPOSITE directions" : "They go in the SAME direction"} → ${resp ? "respiratory" : "metabolic"}.`);
      worked.push(cl.compensation === "uncompensated" ? `Step 3, compensation: the other value (${resp ? "HCO₃⁻" : "PaCO₂"}) is normal, so the body has not compensated yet → uncompensated.` : cl.compensation === "partially compensated" ? `Step 3, compensation: the other value (${resp ? "HCO₃⁻" : "PaCO₂"}) has moved the opposite way to try to fix the pH, but the pH is still abnormal → partially compensated.` : `Step 3, compensation: the pH is normal → fully compensated.`);
    }
    worked.push(`Answer: ${cap(cl.label)}.`);
    const q = skeleton("abg", p, Object.assign({}, o, { topic: T_FLUID, lp: [2], sec: [T_LAB], d: cl.compensation === "uncompensated" || cl.primary === "normal" ? 3 : 4, cj: "analyze-cues", stem: `A client's arterial blood gas results are: pH ${p.pH.toFixed(2)}, PaCO₂ ${p.paco2} mmHg [${kpa(p.paco2)} kPa], HCO₃⁻ ${p.hco3} mmol/L. Which interpretation is correct?` }));
    q.type = "mcq"; q.options = options; q.key = key;
    q.optionRationales = optCats.map(c => {
      if (c.id === cat.id) return `Correct. ${worked.slice(0, worked.length - 1).join(" ")}`;
      const oc = c.label.split(", "), op = oc[0], oComp = oc[1] || "";
      if (op === "normal") return "At least one of the three values is outside its normal range, so this is not a normal blood gas.";
      const oAcid = /acidosis/.test(op), actualAcid = cl.phDir === "acid" || (cl.phDir === "normal" && p.pH < 7.40);
      if (cl.primary === "normal") return `The values are all normal, so there is no ${op}.`;
      if (oAcid !== actualAcid) return `The pH and the values point to ${actualAcid ? "an acidosis" : "an alkalosis"}, not ${oAcid ? "an acidosis" : "an alkalosis"}.`;
      if (op !== cl.primary) return `Check which value matches the pH: here it is ${/^respiratory/.test(cl.primary) ? "PaCO₂ (respiratory)" : "HCO₃⁻ (metabolic)"}, so this is ${cl.primary}, not ${op}.`;
      return `The primary problem is right, but compensation is wrong: ${cl.compensation === "uncompensated" ? "the other value is still normal, so it is uncompensated" : cl.compensation === "partially compensated" ? "the other value has moved but the pH is still abnormal, so it is only partially compensated" : "the pH is back in the normal range, so it is fully compensated"}.`;
    });
    q.worked = worked;
    q.rationale = "Worked solution. " + worked.join(" ");
    if (cl.primary !== "normal") { const base = cl.primary.replace(/^mixed.*/, ""); const causes = ABG_CAUSES[cl.primary]; q.notes = causes ? [{ title: "Likely causes and what the nurse does", text: causes + " Compensation takes time: the lungs respond within minutes, the kidneys over days." }] : []; q.needsReview = true; q.reviewKind = "clinical"; q.reviewNote = "Teaching summary of likely causes and nursing actions for each acid-base problem: please check."; }
    q.drill.exact = cl.label; q.drill.shown = [p.paco2, p.hco3];
    return q;
  }

  /* ---------- lab values ---------- */
  /* One source value in SI units; the US (conventional) value is computed from it. lo/hi: adult reference range (SI). Bands are where numbers are drawn from:
     normal, low / high (abnormal but not dangerous) and critLow / critHigh (dangerous). Bands stay clear of the limits, and also agree with the ranges
     on the flashcards (data/reference.json), so the drills never contradict them. Critical limits differ between laboratories (teaching values). */
  const LAB_REF = {
    sodium: { name: "Sodium", si: "mmol/L", us: "mEq/L", f: 1, sd: 0, ud: 0, lo: 135, hi: 145, crit: [120, 160], b: { normal: [137, 143], low: [128, 133], high: [147, 153], critLow: [110, 118], critHigh: [162, 170] } },
    potassium: { name: "Potassium", si: "mmol/L", us: "mEq/L", f: 1, sd: 1, ud: 1, lo: 3.5, hi: 5.0, crit: [2.5, 6.0], b: { normal: [3.8, 4.7], low: [3.0, 3.3], high: [5.3, 5.8], critLow: [2.0, 2.4], critHigh: [6.2, 7.2] } },
    chloride: { name: "Chloride", si: "mmol/L", us: "mEq/L", f: 1, sd: 0, ud: 0, lo: 98, hi: 107, crit: null, b: { normal: [100, 105], low: [88, 94], high: [110, 116] } },
    bicarbonate: { name: "Bicarbonate", si: "mmol/L", us: "mEq/L", f: 1, sd: 0, ud: 0, lo: 22, hi: 26, crit: [10, null], b: { normal: [23, 25], low: [17, 20], high: [29, 33], critLow: [6, 9] } },
    calcium: { name: "Calcium (total)", si: "mmol/L", us: "mg/dL", f: 4.008, sd: 2, ud: 1, lo: 2.15, hi: 2.60, crit: [1.75, 3.25], b: { normal: [2.28, 2.56], low: [1.9, 2.08], high: [2.68, 2.9], critLow: [1.4, 1.7], critHigh: [3.3, 3.6] } },
    magnesium: { name: "Magnesium", si: "mmol/L", us: "mg/dL", f: 2.431, sd: 2, ud: 1, lo: 0.70, hi: 1.00, crit: [0.4, 2.0], b: { normal: [0.76, 0.94], low: [0.5, 0.62], high: [1.15, 1.5], critLow: [0.2, 0.35], critHigh: [2.2, 3.0] } },
    glucose: { name: "Glucose (fasting)", si: "mmol/L", us: "mg/dL", f: 18, sd: 1, ud: 0, lo: 3.9, hi: 5.6, crit: [2.8, 27.8], b: { normal: [4.2, 5.3], low: [3.0, 3.6], high: [7.0, 11], critLow: [1.8, 2.6], critHigh: [28, 35] } },
    urea: { name: "Urea (BUN)", si: "mmol/L", us: "mg/dL", f: 2.801, sd: 1, ud: 0, lo: 2.5, hi: 7.1, crit: null, b: { normal: [3.8, 6.6], low: [1.5, 2.1], high: [8.5, 14] } },
    creatinine: { name: "Creatinine", si: "µmol/L", us: "mg/dL", f: 1 / 88.4, sd: 0, ud: 2, lo: 45, hi: 110, crit: [null, 400], b: { normal: [60, 100], low: [30, 40], high: [130, 220], critHigh: [420, 650] } },
    hemoglobin: { name: "Hemoglobin", si: "g/L", us: "g/dL", f: 0.1, sd: 0, ud: 1, lo: 120, hi: 175, crit: [70, null], b: { normal: [140, 160], low: [95, 110], high: [185, 200], critLow: [45, 65] } },
    wbc: { name: "White blood cell count", si: "× 10⁹/L", us: "× 10³/µL", f: 1, sd: 1, ud: 1, lo: 4, hi: 11, crit: [2.0, 30], b: { normal: [5.5, 9.5], low: [2.6, 3.5], high: [12.5, 18], critLow: [0.5, 1.8], critHigh: [32, 45] } },
    platelets: { name: "Platelets", si: "× 10⁹/L", us: "× 10³/µL", f: 1, sd: 0, ud: 0, lo: 150, hi: 400, crit: [20, null], b: { normal: [190, 370], low: [90, 120], high: [460, 600], critLow: [5, 18] } },
    inr: { name: "INR (not taking an anticoagulant)", si: "", us: "", f: 1, sd: 1, ud: 1, lo: 0.8, hi: 1.2, crit: [null, 4.5], b: { normal: [0.9, 1.1], high: [1.6, 2.2], critHigh: [5.0, 7.5] } },
    lactate: { name: "Lactate", si: "mmol/L", us: "mg/dL", f: 9.01, sd: 1, ud: 0, lo: 0.5, hi: 2.0, crit: [null, 4.0], b: { normal: [0.8, 1.7], high: [2.6, 3.5], critHigh: [4.4, 8] } },
    albumin: { name: "Albumin", si: "g/L", us: "g/dL", f: 0.1, sd: 0, ud: 1, lo: 35, hi: 50, crit: null, b: { normal: [38, 46], low: [22, 30] } }
  };
  const LAB_KEYS = Object.keys(LAB_REF);
  const LOW_WORD = { sodium: "hyponatremia", potassium: "hypokalemia", calcium: "hypocalcemia", magnesium: "hypomagnesemia", glucose: "hypoglycemia" }, HIGH_WORD = { sodium: "hypernatremia", potassium: "hyperkalemia", calcium: "hypercalcemia", magnesium: "hypermagnesemia", glucose: "hyperglycemia" };
  const flagOf = (lab, si) => { const l = LAB_REF[lab]; return si < l.lo ? "low" : si > l.hi ? "high" : "normal"; };
  /* 0 normal, 1 abnormal, 2 critical (needs action first) */
  const severity = (lab, si) => { const l = LAB_REF[lab], c = l.crit; if (c && ((c[0] !== null && si < c[0]) || (c[1] !== null && si > c[1]))) return 2; return flagOf(lab, si) === "normal" ? 0 : 1; };
  const sample = (r, lab, band) => { const l = LAB_REF[lab], b = l.b[band]; let v = roundTo(b[0] + r() * (b[1] - b[0]), l.sd); return Math.min(b[1], Math.max(b[0], v)); };
  const usOf = (lab, si) => roundTo(si * LAB_REF[lab].f, LAB_REF[lab].ud);
  const unitSp = u => u ? " " + u : "";
  const nameOf = lab => ({ urea: "urea (BUN)", inr: "INR", wbc: "white blood cell count", calcium: "total calcium", glucose: "fasting glucose" })[lab] || LAB_REF[lab].name.toLowerCase();
  /* the value as text in the chosen unit system ("si" = Canadian, "us" = conventional) */
  const valText = (lab, si, units) => { const l = LAB_REF[lab]; return units === "us" ? `${usOf(lab, si)}${unitSp(l.us)}` : `${si}${unitSp(l.si)}`; };
  const bothText = (lab, si) => { const l = LAB_REF[lab]; return l.si === l.us && l.f === 1 ? `${si}${unitSp(l.si)}` : `${si}${unitSp(l.si)} [${usOf(lab, si)}${unitSp(l.us)}]`; };
  const rangeBoth = lab => { const l = LAB_REF[lab]; const us = x => roundTo(x * l.f, l.ud); return l.si === l.us && l.f === 1 ? `${l.lo}–${l.hi}${unitSp(l.si)}` : `${l.lo}–${l.hi}${unitSp(l.si)} [${us(l.lo)}–${us(l.hi)}${unitSp(l.us)}]`; };
  const UNIT_NOTE = "Canadian labs report SI units (mmol/L, µmol/L, g/L). US labs often use conventional units (mg/dL, g/dL, mEq/L). Sodium and potassium are the same number in mmol/L and mEq/L. Reference ranges vary a little between laboratories.";

  const LABEL3 = ["Low", "Normal", "High"];
  function paramsLabFlag(r) { const lab = pick(r, LAB_KEYS), bands = Object.keys(LAB_REF[lab].b).filter(b => !/^crit/.test(b)), band = pick(r, bands); return { lab, si: sample(r, lab, band) }; }
  function buildLabFlag(p, o) {
    const l = LAB_REF[p.lab], flag = flagOf(p.lab, p.si), key = LABEL3.findIndex(x => x.toLowerCase() === flag), units = o.units || "si";
    const q = skeleton("lab-flag", p, Object.assign({}, o, { topic: T_LAB, lp: [1], d: 2, cj: "recognize-cues", stem: `A client's ${nameOf(p.lab)} result is ${valText(p.lab, p.si, units)}${p.lab === "inr" ? " (the client is not taking an anticoagulant)" : ""}. How does this compare with the normal adult range?` }));
    q.type = "mcq"; q.options = LABEL3.slice(); q.key = key;
    const word = flag === "low" ? LOW_WORD[p.lab] : flag === "high" ? HIGH_WORD[p.lab] : "";
    q.optionRationales = LABEL3.map((t, i) => i === key ? `Correct. The normal range is ${rangeBoth(p.lab)}. ${bothText(p.lab, p.si)} is ${flag === "normal" ? "inside the range" : flag === "low" ? "below the lower limit" : "above the upper limit"}${word ? ` (${word})` : ""}.` : `${bothText(p.lab, p.si)} is ${flag === "normal" ? "inside" : flag === "low" ? "below" : "above"} the normal range ${rangeBoth(p.lab)}, so it is not ${t.toLowerCase()}.`);
    q.worked = [`Normal ${nameOf(p.lab)}: ${rangeBoth(p.lab)}.`, `Result: ${bothText(p.lab, p.si)} → ${flag}${word ? " (" + word + ")" : ""}.`, UNIT_NOTE];
    q.rationale = q.worked.join(" ");
    q.drill.exact = flag; q.drill.shown = [p.si]; q.drill.lab = p.lab;
    return q;
  }

  function paramsLabPriority(r) {
    const labs = shuffle(r, LAB_KEYS.filter(k => LAB_REF[k].b.critLow || LAB_REF[k].b.critHigh)), crit = labs[0], bands = ["critLow", "critHigh"].filter(b => LAB_REF[crit].b[b]);
    const items = [{ lab: crit, si: sample(r, crit, pick(r, bands)) }];
    const rest = shuffle(r, LAB_KEYS.filter(k => k !== crit && k !== "inr")).slice(0, 3); // INR is left out of the other results: without the client's medicines a mildly high INR is ambiguous
    rest.forEach((lab, i) => { const bs = Object.keys(LAB_REF[lab].b).filter(b => !/^crit/.test(b)), band = i === 0 ? pick(r, bs.filter(b => b !== "normal").concat(["normal"])) : pick(r, bs); items.push({ lab, si: sample(r, lab, band) }); });
    return { items: shuffle(r, items) };
  }
  function buildLabPriority(p, o) {
    const units = o.units || "si", sev = p.items.map(it => severity(it.lab, it.si)), top = Math.max(...sev);
    if (top !== 2 || sev.filter(s => s === 2).length !== 1) return null;
    const key = sev.indexOf(2), q = skeleton("lab-priority", p, Object.assign({}, o, { topic: T_LAB, lp: [1, 6], d: 3, cj: "prioritize-hypotheses", stem: "A nurse receives these results for four different clients. Which result should the nurse report first?" }));
    q.type = "mcq"; q.options = p.items.map(it => `${cap(nameOf(it.lab))} ${valText(it.lab, it.si, units)}`); q.key = key;
    q.optionRationales = p.items.map((it, i) => { const l = LAB_REF[it.lab], s = sev[i]; return s === 2 ? `Correct. ${bothText(it.lab, it.si)} is far outside the normal range ${rangeBoth(it.lab)}, at a critical level that can quickly become life-threatening: report it first.` : s === 1 ? `${bothText(it.lab, it.si)} is ${flagOf(it.lab, it.si)} (normal ${rangeBoth(it.lab)}) but not at a critical level: report it, after the critical result.` : `${bothText(it.lab, it.si)} is within the normal range ${rangeBoth(it.lab)}: no action is needed.`; });
    q.worked = p.items.map(it => `${cap(nameOf(it.lab))}: ${bothText(it.lab, it.si)} → ${["normal", "abnormal", "CRITICAL"][severity(it.lab, it.si)]}.`).concat([`Answer: ${q.options[key]}.`, "Critical values are limits set by each laboratory and hospital: these are teaching values. " + UNIT_NOTE]);
    q.rationale = "Worked solution. " + q.worked.join(" ");
    q.needsReview = true; q.reviewKind = "regional"; q.reviewNote = "Critical value limits differ between laboratories and hospitals: check them against the local list.";
    q.drill.exact = key; q.drill.shown = p.items.map(it => it.si);
    return q;
  }

  /* electrolyte changes and the signs that point to them (standard textbook associations). Each sign belongs to exactly one change. */
  const SIGNS = [
    { lab: "potassium", dir: "high", signs: ["tall, peaked T waves and a widened QRS on the ECG", "a slow, irregular pulse with muscle weakness after a missed dialysis session", "tingling in the hands and feet with peaked T waves on the monitor"] },
    { lab: "potassium", dir: "low", signs: ["flattened T waves and a U wave on the ECG", "leg cramps, constipation and a weak, irregular pulse after days of vomiting and diuretics", "ST depression and a prominent U wave with muscle weakness"] },
    { lab: "sodium", dir: "low", signs: ["a headache, confusion and nausea that began after drinking large amounts of water", "lethargy and a seizure in a client with SIADH", "new confusion and muscle cramps with a low serum osmolality"] },
    { lab: "sodium", dir: "high", signs: ["intense thirst, dry sticky mucous membranes and agitation in a client who cannot reach water", "restlessness, flushed skin and a high temperature with dry swollen tongue", "irritability and twitching after hours without fluids, with concentrated urine"] },
    { lab: "calcium", dir: "low", signs: ["numbness and tingling around the mouth, and a positive Chvostek's sign", "carpopedal spasm when a blood pressure cuff is inflated (Trousseau's sign) and a prolonged QT interval", "muscle twitching and laryngospasm after a thyroidectomy"] },
    { lab: "calcium", dir: "high", signs: ["constipation, flank pain from kidney stones and a shortened QT interval", "lethargy, bone pain, polyuria and confusion in a client with hyperparathyroidism", "nausea, muscle weakness and kidney stones with a shortened QT"] },
    { lab: "magnesium", dir: "low", signs: ["tremor, very brisk reflexes and torsades de pointes", "tetany and hyperactive deep tendon reflexes in a client with alcohol use disorder", "irritability, muscle spasms and a prolonged QT with refractory low potassium"] },
    { lab: "magnesium", dir: "high", signs: ["absent deep tendon reflexes, drowsiness and slow, shallow breathing", "flushing, low blood pressure and a loss of reflexes during a magnesium sulfate infusion", "lethargy with diminished reflexes and a slow heart rate after too many magnesium-containing antacids"] }
  ];
  const SIGN_LABEL = { "potassium-high": "Hyperkalemia (high potassium)", "potassium-low": "Hypokalemia (low potassium)", "sodium-high": "Hypernatremia (high sodium)", "sodium-low": "Hyponatremia (low sodium)", "calcium-high": "Hypercalcemia (high calcium)", "calcium-low": "Hypocalcemia (low calcium)", "magnesium-high": "Hypermagnesemia (high magnesium)", "magnesium-low": "Hypomagnesemia (low magnesium)" };
  const SIGN_NOTE = { "potassium-high": "High potassium slows the heart's electrical conduction: peaked T waves and a wide QRS can end in a dangerous rhythm.", "potassium-low": "Low potassium makes the heart muscle irritable (flat T waves, U waves) and weakens skeletal and gut muscle.", "sodium-low": "Low sodium lets water move into brain cells: headache, confusion and seizures.", "sodium-high": "High sodium pulls water out of cells: thirst, dry mucous membranes and agitation.", "calcium-low": "Low calcium makes nerves and muscles over-excitable: tingling, spasm, Chvostek's and Trousseau's signs, prolonged QT.", "calcium-high": "High calcium slows nerves, muscle and gut: constipation, weakness, kidney stones, shortened QT.", "magnesium-low": "Low magnesium makes nerves over-excitable, like low calcium, and can cause torsades de pointes.", "magnesium-high": "High magnesium depresses nerves and muscles: lost reflexes first, then slow breathing and a slow heart rate." };
  function paramsLabSigns(r) { const ei = ri(r, 0, SIGNS.length - 1), si = ri(r, 0, SIGNS[ei].signs.length - 1); return { ei, si }; }
  function buildLabSigns(p, o) {
    const e = SIGNS[p.ei], id = `${e.lab}-${e.dir}`, r2 = rng(o.seed ^ 0x2545f491), others = shuffle(r2, SIGNS.filter(x => x !== e)), diffLab = others.filter(x => x.lab !== e.lab);
    const picks = [diffLab[0], diffLab[1], others.find(x => x.lab === e.lab) || diffLab[2]].filter(Boolean), cats = shuffle(r2, [e].concat(picks.slice(0, 3))), labels = cats.map(c => SIGN_LABEL[`${c.lab}-${c.dir}`]);
    const key = cats.indexOf(e), l = LAB_REF[e.lab], sign = e.signs[p.si];
    const q = skeleton("lab-signs", p, Object.assign({}, o, { topic: T_FLUID, lp: [1], sec: [T_LAB], d: 3, cj: "analyze-cues", stem: `A client has ${sign}. Which electrolyte imbalance is most likely?` }));
    q.type = "mcq"; q.options = labels; q.key = key;
    q.optionRationales = cats.map(c => { const cid = `${c.lab}-${c.dir}`; return c === e ? `Correct. ${SIGN_NOTE[cid]} The lab would show ${l.name.toLowerCase().replace(" (total)", "")} ${e.dir === "high" ? "above" : "below"} ${e.dir === "high" ? l.hi : l.lo} ${l.si} [${e.dir === "high" ? roundTo(l.hi * l.f, l.ud) : roundTo(l.lo * l.f, l.ud)} ${l.us}].` : `${SIGN_NOTE[cid]} These signs point to a different imbalance.`; });
    q.worked = [`Signs: ${sign}.`, SIGN_NOTE[id], `Answer: ${SIGN_LABEL[id]}. In practice the nurse confirms with the lab value (${l.name.toLowerCase().replace(" (total)", "")}: normal ${rangeBoth(e.lab)}) and tells the provider.`];
    q.rationale = "Worked solution. " + q.worked.join(" ");
    q.needsReview = true; q.reviewKind = "clinical"; q.reviewNote = "Textbook links between electrolyte changes and ECG changes or signs: please check.";
    q.drill.exact = id; q.drill.shown = [];
    return q;
  }

  /* ---------- the registry ---------- */
  const KINDS = {
    "dose-tabs": { params: paramsTabs, build: buildTabs }, "dose-liquid": { params: paramsLiquid, build: buildLiquid }, "dose-weight": { params: paramsWeight, build: buildWeight },
    "dose-flow": { params: paramsFlow, build: buildFlow }, "dose-drip": { params: paramsDrip, build: buildDrip }, "dose-recon": { params: paramsRecon, build: buildRecon },
    "dose-units": { params: paramsUnits, build: buildUnits }, "dose-peds": { params: paramsPeds, build: buildPeds }, abg: { params: paramsAbg, build: buildAbg },
    "lab-flag": { params: paramsLabFlag, build: buildLabFlag }, "lab-priority": { params: paramsLabPriority, build: buildLabPriority }, "lab-signs": { params: paramsLabSigns, build: buildLabSigns }
  };
  /* Limits that the generated numbers must stay inside (tests/test-drills.js checks every question against them, and against its own table). */
  const LIMITS = { "dose-tabs": TAB_LIMITS, "dose-liquid": LIQ_LIMITS, "dose-flow": FLOW_LIMITS, "dose-drip": DRIP_LIMITS, "dose-recon": RECON_LIMITS, "dose-units": UNITS_LIMITS, "dose-weight": { weightKg: Object.fromEntries(WT_DRUGS.map(d => [d.n, d.w])), maxDoseMg: Object.fromEntries(WT_DRUGS.map(d => [d.n, d.max])) }, abg: ABG_LIMITS };

  function make(kind, seed, opts) {
    const k = KINDS[kind]; if (!k) throw new Error("unknown drill " + kind);
    const o = { seed: seed >>> 0, units: (opts && opts.units) || "si" }, r = rng(o.seed);
    for (let i = 0; i < 300; i++) { const q = k.build(k.params(r), o); if (q) return q; }
    throw new Error("could not generate " + kind + " for seed " + seed);
  }
  const parseId = id => { const m = /^drill-([a-z0-9-]+?)-([a-z0-9]+)$/.exec(id || ""); return m && KINDS[m[1]] ? { kind: m[1], seed: parseInt(m[2], 36) >>> 0 } : null; };
  const isDrillId = id => !!parseId(id);
  /* keep: {id: params} of questions she missed or reported: those numbers are used again exactly, even if a generator changes later. */
  function fromId(id, keep, opts) {
    const m = parseId(id); if (!m) return null;
    const o = { seed: m.seed, units: (opts && opts.units) || "si" };
    if (keep && keep[id]) { const q = KINDS[m.kind].build(keep[id], o); if (q) return q; }
    try { return make(m.kind, m.seed, opts); } catch (e) { return null; }
  }
  /* rebuild an existing question for another unit system (lab drills) */
  const rebuild = (q, opts) => q.drill ? KINDS[q.drill.kind].build(q.drill.params, { seed: q.drill.seed, units: (opts && opts.units) || "si" }) || q : q;
  const newSeed = () => ((Math.random() * 4294967296) ^ Date.now()) >>> 0;

  return { GROUPS, GROUP_OF, KIND_NAME, KINDS, LIMITS, LAB_REF, ABG_CATS, SIGNS, UNIT_NOTE, rng, roundTo, onBoundary, evalExpr, classifyAbg, flagOf, severity, usOf, make, fromId, parseId, isDrillId, rebuild, newSeed, ruleOf };
})();
if (typeof module === "object" && module.exports) module.exports = Drills;
