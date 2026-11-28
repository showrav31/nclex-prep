// Simulation test for the mock exam engine (js/mockengine.js). Runs several hundred synthetic candidates of different abilities
// through whole exams and checks the exam rules. Prints the length distribution for each ability.
//   node tests/simulate-mock.js            (about 10 seconds)
const fs = require("fs"), path = require("path");
const E = require(process.env.MOCK_ENGINE || "../js/mockengine.js"); // (MOCK_ENGINE lets a mutation test point at a deliberately broken copy)
const root = path.join(__dirname, "..");
const read = f => JSON.parse(fs.readFileSync(path.join(root, f), "utf8"));

// ---- the pool, built from the data files the same way as the app does it (js/mock.js, mockPool)
const syl = read("data/syllabus.json"), weights = {};
syl.categories.forEach(c => { weights[c.id] = c.weightMid; });
const stdRaw = [];
fs.readdirSync(path.join(root, "data/questions")).filter(f => f.endsWith(".json")).sort().forEach(f => read("data/questions/" + f).questions.forEach(q => stdRaw.push({ id: q.id, cat: q.categoryId, d: q.difficulty, type: q.type, cj: q.cjStep })));
read("data/questions.json").questions.forEach(q => stdRaw.push({ id: q.id, cat: q.topic.split("--")[0], d: undefined, type: q.type, cj: null }));
const cases = read("data/casestudies.json").caseStudies.map(c => ({ id: c.id, items: c.questions.map(q => ({ id: q.id, cat: q.categoryId, d: q.difficulty, type: q.type, cj: q.cjStep })) }));
const pool = E.buildPool(stdRaw, cases, weights);
const EX = syl.exam;

let failed = 0;
const check = (ok, msg) => { if (!ok) { failed++; console.log("✘ " + msg); } return ok; };
const pass = msg => console.log("✔ " + msg);

// ---- the rules in data/syllabus.json that the engine must follow
check(EX.minItems === E.MODES.full.min && EX.maxItems === E.MODES.full.max && EX.timeLimitHours * 60 === E.MODES.full.minutes, "full mock uses the official 85 / 150 questions and 5 hours");
check(EX.minLengthBreakdown.caseStudies === E.MODES.full.cases && EX.minLengthBreakdown.pretestItems === E.MODES.full.pretest && EX.standAloneClinicalJudgmentPercent === E.MODES.full.cj, "full mock uses the official 3 case studies, 15 pretest items and 10% stand-alone clinical judgment");
check(EX.minLengthBreakdown.contentItems + EX.minLengthBreakdown.caseStudyItems + EX.minLengthBreakdown.pretestItems === EX.minItems, "official breakdown adds up to the minimum length (52 + 18 + 15)");
check(EX.canReturnToPreviousItem === false && EX.mustAnswerEveryItem === true && EX.breaksCountTowardTime === true, "the official rules say: no going back, every question answered, breaks count toward the time");
pass("official rules read from data/syllabus.json");

// ---- a synthetic candidate: answers by the Rasch model with a true ability
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pRight = (theta, b) => 1 / (1 + Math.exp(-(theta - b)));
// independent recomputation of the estimate (plain loops, a finer grid), to check the engine's incremental update
function eap(items) {
  let sw = 0, s1 = 0, s2 = 0;
  for (let t = -6; t <= 6.0001; t += 0.01) {
    let lp = -0.5 * (t / 2) * (t / 2);
    items.forEach(it => { const p = 1 / (1 + Math.exp(-(t - it.b))), r = it.g / it.m; lp += r * Math.log(p) + (1 - r) * Math.log(1 - p); });
    const w = Math.exp(lp); sw += w; s1 += w * t; s2 += w * t * t;
  }
  const m = s1 / sw; return { th: m, se: Math.sqrt(s2 / sw - m * m) };
}

// runs one whole exam. opts: {mode, theta, seed, seen, flipPretest, stopAt, roundTrip}
function runExam(o) {
  const seen = o.seen || {}, rr = rng(o.seed * 31 + 7);
  let st = E.create(o.mode, pool, seen, o.seed, "t-" + o.seed);
  const problems = [];
  let steps = 0;
  while (!st.done) {
    if (o.stopAt && st.items.length >= o.stopAt) return { st, problems };
    const cur = E.next(st, pool, seen);
    if (!cur) { problems.push("no question available at position " + (st.items.length + 1)); break; }
    const it = pool.byId[cur.id];
    let right = rr() < pRight(o.theta, it.b);
    const useRr = right; // (the random number is always drawn, so flipping pretest answers cannot shift later draws)
    if (cur.pre && o.flipPretest) right = !right;
    const before = { n: st.items.length, th: st.th, pre: cur.pre };
    const done = E.answer(st, pool, right ? 1 : 0, 1, 60);
    // the stop rules, checked from outside
    const n = st.items.length, lo = st.th - 1.96 * st.se, hi = st.th + 1.96 * st.se;
    if (n < st.cfg.min && done) problems.push("stopped before the minimum length at " + n);
    if (n >= st.cfg.max) { if (!done || done.reason !== "max" || done.pass !== (st.th >= 0)) problems.push("maximum-length rule wrong at " + n); }
    else if (n >= st.cfg.min && (lo > 0 || hi < 0)) { if (!done || done.reason !== "ci" || done.pass !== (lo > 0)) problems.push("95% interval rule not applied at " + n); }
    else if (done) problems.push("stopped without a rule at " + n);
    if (cur.pre && Math.abs(st.th - before.th) > 1e-12) problems.push("a pretest item changed the estimate");
    if (o.roundTrip && n % 10 === 0 && !st.done) st = JSON.parse(JSON.stringify(st)); // save and resume
    if (++steps > 400) { problems.push("runaway"); break; }
  }
  return { st, problems };
}

function examChecks(st, mode, tag) {
  const cfg = st.cfg, items = st.items, errs = [];
  if (items.length < cfg.min || items.length > cfg.max) errs.push(`length ${items.length}`);
  const ids = items.map(i => i.id); if (new Set(ids).size !== ids.length) errs.push("repeated question");
  const caseItems = items.filter(i => i.cs), pre = items.filter(i => i.pre), std = items.filter(i => !i.cs);
  const caseIds = [...new Set(caseItems.map(i => i.cs))];
  if (caseIds.length !== cfg.cases || caseItems.length !== 6 * cfg.cases) errs.push(`case studies ${caseIds.length}, case questions ${caseItems.length}`);
  caseIds.forEach(cid => {
    const pos = items.map((i, p) => i.cs === cid ? p : -1).filter(p => p >= 0), c = cases.find(x => x.id === cid);
    if (pos.length !== 6 || pos.some((p, k) => k && p !== pos[k - 1] + 1) || pos.some((p, k) => items[p].id !== c.items[k].id)) errs.push("case " + cid + " is not 6 questions in a row, in order");
  });
  if (pre.length !== cfg.pretest) errs.push(`pretest items ${pre.length}`);
  if (pre.some(i => i.cs)) errs.push("a case-study question was a pretest item");
  if (pre.some(i => i.pre && items.indexOf(i) >= cfg.min)) errs.push("pretest item after the minimum length");
  const cj = std.filter(i => i.cj), cjShare = cj.length / std.length;
  if (cj.some(i => !E.NEXT_GEN.includes(i.t) || !i.j)) errs.push("a stand-alone clinical judgment slot got a question that is not a Next Gen clinical judgment item");
  const wantCj = cfg.cj / 100;
  if (Math.abs(cj.length - wantCj * std.length) > 1.5) errs.push(`stand-alone clinical judgment items ${cj.length} of ${std.length}`);
  // content mix over the stand-alone questions
  const worst = Object.keys(weights).map(c => { const share = std.filter(i => i.c === c).length / std.length * 100, w = pool.weights[c] * 100; return { c, share, w, diff: Math.abs(share - w), n: std.filter(i => i.c === c).length }; });
  const bad = mode === "full" ? worst.filter(x => x.diff > 3) : worst.filter(x => Math.abs(x.n - pool.weights[x.c] * std.length) > 1.0001);
  if (bad.length) errs.push("category share off: " + bad.map(x => `${x.c} ${x.share.toFixed(1)}% vs ${x.w.toFixed(1)}%`).join(", "));
  const maxDiff = Math.max(...worst.map(x => x.diff));
  return { errs, maxDiff, cjShare };
}

// ---- 1. several hundred synthetic candidates, full mock
const LEVELS = [-2.5, -1.5, -0.75, -0.4, -0.2, 0, 0.2, 0.4, 0.75, 1.5, 2.5], PER = 50;
const stats = {}, allProblems = [];
let examsRun = 0, worstShare = 0;
LEVELS.forEach((theta, li) => {
  const lens = [], passes = []; const reasons = {};
  for (let k = 0; k < PER; k++) {
    const seed = 1000 + li * 997 + k * 13;
    const { st, problems } = runExam({ mode: "full", theta, seed });
    examsRun++;
    const ec = examChecks(st, "full"); worstShare = Math.max(worstShare, ec.maxDiff);
    [...problems, ...ec.errs].forEach(p => allProblems.push(`θ=${theta} seed ${seed}: ${p}`));
    lens.push(st.items.length); passes.push(st.done.pass); reasons[st.done.reason] = (reasons[st.done.reason] || 0) + 1;
  }
  lens.sort((a, b) => a - b);
  stats[theta] = { lens, passRate: passes.filter(Boolean).length / PER, at85: lens.filter(n => n === 85).length / PER, at150: lens.filter(n => n === 150).length / PER, reasons };
});
check(allProblems.length === 0, `${examsRun} full exams: ${allProblems.length ? allProblems.slice(0, 8).join("; ") : "lengths, case studies, pretest, repeats, content mix and stop rules are all right"}`);
if (!allProblems.length) pass(`${examsRun} full exams: lengths 85 to 150, exactly 3 case studies (6 questions in a row, in order) and 15 pretest items each, no repeats, content mix within ±3 points (worst ${worstShare.toFixed(1)}), stop rules applied exactly`);

console.log("\nLength distribution (full mock, " + PER + " synthetic candidates per ability; ability 0.0 is the practice passing line)");
console.log("ability   min  median  mean   p90   max   at 85   at 150   pass rate");
LEVELS.forEach(t => {
  const s = stats[t], l = s.lens, q = p => l[Math.min(l.length - 1, Math.floor(p * l.length))], mean = l.reduce((a, b) => a + b, 0) / l.length;
  console.log(String(t.toFixed(2)).padStart(7), String(l[0]).padStart(5), String(q(0.5)).padStart(6), mean.toFixed(1).padStart(6), String(q(0.9)).padStart(5), String(l[l.length - 1]).padStart(5), (Math.round(s.at85 * 100) + "%").padStart(7), (Math.round(s.at150 * 100) + "%").padStart(8), (Math.round(s.passRate * 100) + "%").padStart(10));
});
console.log("");

// ---- 2. what the distributions must show
const strong = stats[2.5], weak = stats[-2.5], mid = stats[0];
check(strong.passRate >= 0.98 && strong.lens[Math.floor(PER / 2)] <= 90 && strong.at85 >= 0.5, `a very strong candidate (ability +2.5) ends near 85 questions as a pass (pass ${Math.round(strong.passRate * 100)}%, median ${strong.lens[Math.floor(PER / 2)]}, ${Math.round(strong.at85 * 100)}% stop at exactly 85)`);
check(weak.passRate <= 0.02 && weak.lens[Math.floor(PER / 2)] <= 90 && weak.at85 >= 0.5, `a very weak candidate (ability -2.5) ends near 85 questions as a fail (pass ${Math.round(weak.passRate * 100)}%, median ${weak.lens[Math.floor(PER / 2)]})`);
check(mid.at150 >= 0.4 && mid.passRate > 0.2 && mid.passRate < 0.8, `a borderline candidate (ability 0.0) often reaches 150 (${Math.round(mid.at150 * 100)}% do) and passes only about half the time (${Math.round(mid.passRate * 100)}%)`);
check(stats[0.2].at150 >= 0.25 && stats[-0.2].at150 >= 0.25, "candidates just either side of the line also often need a long exam");
check(LEVELS.every((t, i) => i === 0 || stats[LEVELS[i - 1]].passRate <= stats[t].passRate + 0.1), "the pass rate rises with ability");
check(LEVELS.every(t => stats[t].lens.every(n => n >= 85 && n <= 150)), "every exam length is between 85 and 150");
pass("length distribution and pass rates behave as expected");

// ---- 2b. the exam is adaptive: stronger candidates get harder questions, and the next question is near the current estimate
{
  const meanB = {}, gap = {}, base = {};
  [-1.5, 0, 1.5].forEach((theta, li) => {
    let sb = 0, sg = 0, k = 0;
    for (let r = 0; r < 30; r++) {
      const { st } = runExam({ mode: "full", theta, seed: 3000 + li * 100 + r });
      st.items.forEach((it, i) => { if (it.cs || it.pre || it.cj) return; sb += it.b; sg += Math.abs(it.b - (i ? st.items[i - 1].th : 0)); k++; });
    }
    meanB[theta] = sb / k; gap[theta] = sg / k;
    const stdPool = Object.values(pool.byId).filter(x => !cases.some(c => c.items.some(i => i.id === x.id)));
    base[theta] = stdPool.reduce((a, x) => a + Math.abs(x.b - theta), 0) / stdPool.length;
  });
  check(meanB[-1.5] < meanB[0] - 0.2 && meanB[0] < meanB[1.5] - 0.2, `stronger candidates get harder questions (mean difficulty ${meanB[-1.5].toFixed(2)} for -1.5, ${meanB[0].toFixed(2)} for 0, ${meanB[1.5].toFixed(2)} for +1.5)`);
  check([-1.5, 0, 1.5].every(t => gap[t] < base[t] * 0.85), `each question is closer to the current estimate than a random question would be (mean distance ${[-1.5, 0, 1.5].map(t => gap[t].toFixed(2) + " vs " + base[t].toFixed(2)).join(", ")})`);
}

// ---- 3. pretest items are invisible to the estimate: flipping the answers to them changes nothing else
{
  let same = 0, N = 20;
  for (let k = 0; k < N; k++) {
    const a = runExam({ mode: "full", theta: 0.3, seed: 5000 + k }).st, b = runExam({ mode: "full", theta: 0.3, seed: 5000 + k, flipPretest: true }).st;
    if (a.items.length === b.items.length && a.items.every((it, i) => it.id === b.items[i].id && it.th === b.items[i].th) && a.th === b.th) same++;
  }
  check(same === N, `answers to the 15 pretest items never change the estimate or the questions that follow (${same}/${N} exams identical)`);
  const e = runExam({ mode: "full", theta: 0.3, seed: 5000 }).st, ref = eap(e.items.filter(i => !i.pre));
  check(Math.abs(ref.th - e.th) < 0.01 && Math.abs(ref.se - e.se) < 0.01, `the engine's estimate (${e.th.toFixed(3)} ± ${e.se.toFixed(3)}) matches an independent recomputation from the scored questions only (${ref.th.toFixed(3)} ± ${ref.se.toFixed(3)})`);
}

// ---- 4. saving and resuming gives the same exam
{
  let same = 0, N = 10;
  for (let k = 0; k < N; k++) {
    const a = runExam({ mode: "full", theta: 0.1, seed: 7000 + k }).st, b = runExam({ mode: "full", theta: 0.1, seed: 7000 + k, roundTrip: true }).st;
    if (a.items.length === b.items.length && a.items.every((it, i) => it.id === b.items[i].id && it.th === b.items[i].th)) same++;
  }
  check(same === N, `an exam saved as text and resumed every 10 questions is identical to one that never stopped (${same}/${N})`);
}

// ---- 5. the time rule
{
  const probs = [];
  for (let k = 0; k < 20; k++) {
    const early = runExam({ mode: "full", theta: 2.5, seed: 8000 + k, stopAt: 40 }).st;
    const r1 = E.timeUp(early);
    if (r1.reason !== "time-min" || r1.pass !== false) probs.push("time out before 85 should fail (even a strong candidate)");
    const late = runExam({ mode: "full", theta: k % 2 ? 0.4 : -0.4, seed: 8100 + k, stopAt: 100 }).st;
    if (late.done) continue; // the interval rule already ended this one
    const want = late.th >= 0, r2 = E.timeUp(late);
    if (r2.reason !== "time" || r2.pass !== want) probs.push("time out after 85 should let the final estimate decide");
    if (E.timeUp(late) !== late.done) probs.push("a finished exam must keep its first result");
  }
  check(probs.length === 0, "run-out-of-time rule: fewer than 85 answered fails, otherwise the final estimate decides" + (probs.length ? ": " + probs[0] : ""));
  const q = runExam({ mode: "full", theta: 0, seed: 8300, stopAt: 30 }).st; check(E.quit(q).reason === "quit", "quitting ends the exam with no pass");
  const s = E.create("full", pool, {}, 1); s.elapsed = 0; check(E.remaining(s) === 300 * 60000, "the full mock clock starts at exactly 5 hours");
  const m = E.create("mini", pool, {}, 1); check(E.remaining(m) === 45 * 60000, "the mini mock clock starts at exactly 45 minutes");
}

// ---- 6. mini mock: 25 questions, 1 case study, 4 pretest items
{
  const probs = []; const lens = [], miniPass = { "-2": [0, 0], "0": [0, 0], "2": [0, 0] };
  for (let k = 0; k < 60; k++) {
    const theta = [-2, 0, 2][k % 3], { st, problems } = runExam({ mode: "mini", theta, seed: 9000 + k });
    miniPass[theta][0] += st.done.pass ? 1 : 0; miniPass[theta][1]++;
    const ec = examChecks(st, "mini"); [...problems, ...ec.errs].forEach(p => probs.push(p));
    lens.push(st.items.length); if (st.done.reason !== "max") probs.push("a mini mock must end by the maximum-length rule, not " + st.done.reason);
  }
  console.log("Mini mock (always 25 questions): share above the passing line for ability -2 / 0 / +2: " + ["-2", "0", "2"].map(t => Math.round(miniPass[t][0] / miniPass[t][1] * 100) + "%").join(" / "));
  check(probs.length === 0 && lens.every(n => n === 25), "60 mini mocks: always 25 questions, 1 case study, 4 pretest items, no repeats, content mix within one question of the weights" + (probs.length ? ": " + probs.slice(0, 5).join("; ") : ""));
}

// ---- 7. no question is repeated in a later mock while unseen ones are left
{
  const seen = {}; let order = 0, repeats = 0, caseRepeats = 0; const used = [];
  for (let m = 0; m < 2; m++) {
    const { st } = runExam({ mode: "full", theta: 0, seed: 12000 + m, seen });
    st.items.forEach(i => { if (seen[i.id] !== undefined) repeats++; });
    st.items.forEach(i => { seen[i.id] = order; }); order++; used.push(st.items.length);
  }
  check(repeats === 0, `two full mocks in a row (${used.join(" + ")} questions) share no question`);
  // after the whole pool has been used, questions come round again (the least recently seen first), and the exam still works
  let guard = 0, total = 0; const poolSize = Object.keys(pool.byId).length;
  const seen2 = {}; order = 0; let firstRepeatAt = -1, exams = 0;
  while (total < poolSize * 1.3 && guard++ < 30) {
    const { st, problems } = runExam({ mode: "mini", theta: 0, seed: 13000 + guard, seen: seen2 });
    if (problems.length) { check(false, "exam failed while the pool was being used up: " + problems[0]); break; }
    exams++;
    st.items.forEach(i => { if (seen2[i.id] !== undefined && firstRepeatAt < 0) firstRepeatAt = total; seen2[i.id] = order; total++; }); order++;
  }
  check(firstRepeatAt < 0 || firstRepeatAt >= poolSize * 0.5, `repeats start only once most of the pool has been used (first repeat after ${firstRepeatAt < 0 ? "never" : firstRepeatAt} of ${poolSize} questions)`);
  const caseUse = {}; for (let m = 0; m < 4; m++) { const { st } = runExam({ mode: "full", theta: 0, seed: 14000 + m, seen: caseUse.s = caseUse.s || {} }); const ids = [...new Set(st.items.filter(i => i.cs).map(i => i.cs))]; ids.forEach(c => { if (caseUse[c]) caseRepeats++; caseUse[c] = 1; }); st.items.forEach(i => { caseUse.s[i.id] = m; }); }
  check(caseRepeats === 0, "the 12 case studies are used up before any case study comes round again (4 full mocks, no repeat)");
}

console.log(failed ? `\n${failed} check(s) FAILED` : "\nAll mock exam simulation checks passed");
process.exit(failed ? 1 : 0);
