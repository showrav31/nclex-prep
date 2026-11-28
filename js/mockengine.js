/* Mock exam engine: a simplified, adaptive version of the NCLEX-RN administration rules (data/syllabus.json, "exam").
   PRACTICE ONLY: the real algorithm, its item difficulty values and its passing standard are not public.

   Pure logic, no screen code, so that tests/simulate-mock.js can run hundreds of synthetic candidates through it in Node.
   Everything about a running exam lives in one plain object (the "state"), which is saved in S.mockRun and can be resumed.

   Ability: a Rasch (one-parameter IRT) model. A question's difficulty 1 to 5 becomes b = difficulty - 3 logits (-2 to +2); the chance
   of a right answer is 1 / (1 + e^-(ability - b)). After each scored question the ability is re-estimated (expected a posteriori on a grid,
   with a wide prior so that a run of right or wrong answers cannot run away). Partial credit counts as a fraction of a right answer.
   The 95% confidence interval is the estimate +/- 1.96 standard errors.
   The practice passing line is 0.0 on this site's own scale (PASS).

   Next question: the category furthest below its target share (weightMid, normalised) is chosen, then the unseen question in that category
   whose difficulty is closest to the current estimate (one of the 3 closest, picked at random, so that exams differ).
   Layout of an exam: exactly `cases` case studies (6 questions in a row, shown with their exhibits), `pretest` unscored pretest questions
   (chosen without looking at the estimate; she cannot tell them apart) and about `cj`% stand-alone clinical judgment (Next Gen) questions,
   all inside the first `min` questions, so that the shortest exam already contains everything.
   Stop rules, checked after every answer: (1) after `min` questions, stop when the 95% interval is entirely above or below the passing line;
   (2) at `max` questions the final estimate decides; (3) when time runs out: fail if fewer than `min` were answered, otherwise the final estimate decides. */
const MockEngine = (() => {
  const PASS = 0, Z = 1.96, PRIOR_SD = 2;
  const GRID = []; for (let i = 0; i <= 240; i++) GRID.push(-6 + i * 0.05);
  const MODES = {
    full: { id: "full", name: "Full mock", min: 85, max: 150, minutes: 300, cases: 3, pretest: 15, cj: 10 },
    mini: { id: "mini", name: "Mini mock", min: 25, max: 25, minutes: 45, cases: 1, pretest: 4, cj: 10 } // the same rules, scaled down to 25 questions
  };
  const NEXT_GEN = ["matrix", "trend", "dropdown", "highlight", "dragdrop", "bowtie"];
  const levelOf = d => (Number.isFinite(d) ? Math.min(5, Math.max(1, d)) : 3) - 3;

  /* ----- seeded random numbers (the state keeps the generator's position, so a resumed exam carries on the same way) ----- */
  function rnd(st) { st.rs = (st.rs + 0x6D2B79F5) >>> 0; let t = st.rs; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }

  /* ----- the pool: items = [{id, cat, d, type, cj}], cases = [{id, items: [{id, cat, d, type, cj} x6]}], weights = {cat: weight} ----- */
  function buildPool(items, cases, weights) {
    const total = Object.values(weights).reduce((a, b) => a + b, 0), w = {}, byId = {}, byCat = {};
    Object.keys(weights).forEach(c => { w[c] = weights[c] / total; byCat[c] = []; });
    const prep = it => ({ id: it.id, cat: it.cat, b: levelOf(it.d), type: it.type, ng: NEXT_GEN.includes(it.type), cj: it.cj || null });
    items.forEach(it => { const p = prep(it); if (!byCat[p.cat]) return; byId[p.id] = p; byCat[p.cat].push(p); });
    const cs = cases.map(c => ({ id: c.id, items: c.items.map(it => { const p = prep(it); byId[p.id] = p; return p; }) }));
    return { weights: w, byId, byCat, cases: cs, cats: Object.keys(w) };
  }

  /* ----- the layout: which positions are case-study blocks, pretest or stand-alone clinical judgment ----- */
  function makeSchedule(st) {
    const cfg = st.cfg, nb = cfg.cases, free = cfg.min - 6 * nb; // stand-alone positions among the first `min`
    const minGap = Math.max(3, Math.floor(free / (nb + 1) * 0.5));
    let cuts = null;
    for (let tries = 0; tries < 300 && !cuts; tries++) { // how many stand-alone questions come before each case block
      const c = Array.from({ length: nb }, () => minGap + Math.floor(rnd(st) * (free - 2 * minGap + 1))).sort((a, b) => a - b);
      if (c.every((x, i) => i === 0 || x - c[i - 1] >= minGap)) cuts = c;
    }
    if (!cuts) cuts = Array.from({ length: nb }, (_, i) => Math.round(free * (i + 1) / (nb + 1)));
    const sched = []; let std = 0, bi = 0;
    while (sched.length < cfg.max) {
      if (bi < nb && std === cuts[bi] && sched.length < cfg.min) { for (let n = 1; n <= 6; n++) sched.push({ k: "case", c: bi, n }); bi++; continue; }
      sched.push({ k: "std", pre: false, cj: false }); std++;
    }
    const stdPos = sched.map((s, i) => s.k === "std" && i < cfg.min ? i : -1).filter(i => i >= 0);
    for (let i = stdPos.length - 1; i > 0; i--) { const j = Math.floor(rnd(st) * (i + 1)); [stdPos[i], stdPos[j]] = [stdPos[j], stdPos[i]]; }
    stdPos.slice(0, cfg.pretest).forEach(p => { sched[p].pre = true; });
    const p = cfg.cj / 100, phase = rnd(st); let k = 0; // stand-alone clinical judgment questions, evenly spread
    sched.forEach(s => { if (s.k !== "std") return; k++; s.cj = Math.floor(k * p + phase) > Math.floor((k - 1) * p + phase); });
    return sched;
  }

  /* ----- ability estimate ----- */
  const LP = new WeakMap(); // log posterior on the grid, kept beside the state (rebuilt from the answers after a resume)
  function addResp(a, b, r) { for (let i = 0; i < GRID.length; i++) { const x = GRID[i] - b; a[i] -= r * Math.log1p(Math.exp(-x)) + (1 - r) * Math.log1p(Math.exp(x)); } }
  function summarize(a) {
    let m = -Infinity; for (const v of a) if (v > m) m = v;
    let sw = 0, s1 = 0, s2 = 0;
    for (let i = 0; i < a.length; i++) { const w = Math.exp(a[i] - m); sw += w; s1 += w * GRID[i]; s2 += w * GRID[i] * GRID[i]; }
    const mean = s1 / sw; return { th: mean, se: Math.sqrt(Math.max(s2 / sw - mean * mean, 1e-9)) };
  }
  function lpOf(st) {
    let a = LP.get(st);
    if (!a) { a = GRID.map(t => -0.5 * (t / PRIOR_SD) * (t / PRIOR_SD)); st.items.forEach(it => { if (!it.pre) addResp(a, it.b, it.g / it.m); }); LP.set(st, a); }
    return a;
  }
  const interval = st => ({ lo: st.th - Z * st.se, hi: st.th + Z * st.se });

  /* ----- start an exam. seen = {questionId: how recently it was seen (higher = more recent)}; a question that is not in seen has never been seen ----- */
  function create(modeId, pool, seen, seed, id) {
    const cfg = Object.assign({}, MODES[modeId]);
    const st = { v: 1, id: id || "mock-" + (seed >>> 0).toString(36), mode: modeId, cfg, rs: seed >>> 0, items: [], cur: null, elapsed: 0, breakMs: 0, th: 0, se: PRIOR_SD, stdN: 0, cnt: {}, caseIds: [], sched: null, done: null };
    pool.cats.forEach(c => { st.cnt[c] = 0; });
    const seenCase = c => Math.max(-1, ...c.items.map(it => seen[it.id] === undefined ? -1 : seen[it.id]));
    st.caseIds = pool.cases.map(c => ({ id: c.id, r: seenCase(c), j: rnd(st) })).sort((a, b) => a.r - b.r || a.j - b.j).slice(0, cfg.cases).map(c => c.id);
    st.sched = makeSchedule(st);
    LP.set(st, GRID.map(t => -0.5 * (t / PRIOR_SD) * (t / PRIOR_SD)));
    return st;
  }

  /* ----- choose the next stand-alone question ----- */
  function pickStd(st, pool, seen, slot) {
    const used = new Set(st.items.map(i => i.id)), n = st.stdN;
    const order = pool.cats.map(c => ({ c, def: pool.weights[c] * (n + 1) - st.cnt[c] + rnd(st) * 1e-6 })).sort((a, b) => b.def - a.def);
    for (const { c } of order) {
      let list = pool.byCat[c].filter(it => !used.has(it.id));
      if (slot.cj) { const ng = list.filter(it => it.ng && it.cj); if (ng.length) list = ng; }
      if (!list.length) continue;
      const rec = it => seen[it.id] === undefined ? -1 : seen[it.id], tier = Math.min(...list.map(rec)); // unseen first, then the least recently seen
      list = list.filter(it => rec(it) === tier);
      if (slot.pre) return list[Math.floor(rnd(st) * list.length)]; // pretest items are not chosen by ability
      list = list.map(it => ({ it, gap: Math.abs(it.b - st.th) + rnd(st) * 1e-3 })).sort((a, b) => a.gap - b.gap).slice(0, 3);
      return list[Math.floor(rnd(st) * list.length)].it;
    }
    return null;
  }

  /* The question to show now (the same one until it is answered, also after a resume). Returns {id, pos, pre, cj, caseId, n} or null when the exam is over. */
  function next(st, pool, seen) {
    if (st.done) return null;
    if (st.cur) return st.cur;
    const pos = st.items.length + 1, slot = st.sched[pos - 1];
    if (!slot) return null;
    let it, extra = {};
    if (slot.k === "case") { const c = pool.cases.find(x => x.id === st.caseIds[slot.c]); it = c.items[slot.n - 1]; extra = { caseId: c.id, n: slot.n }; }
    else it = pickStd(st, pool, seen || {}, slot);
    if (!it) return null;
    st.cur = Object.assign({ id: it.id, pos, pre: !!slot.pre, cj: !!slot.cj, t0: st.elapsed, brk: 0 }, extra);
    return st.cur;
  }

  /* ----- record an answer; returns st.done (set when an exam stop rule applies) ----- */
  function answer(st, pool, got, max, secs) {
    const cur = st.cur, it = pool.byId[cur.id];
    const rec = { id: it.id, c: it.cat, t: it.type, j: it.cj, b: it.b, g: got, m: max, s: Math.round(secs), pre: cur.pre ? 1 : 0, cs: cur.caseId || undefined, cj: cur.cj ? 1 : 0 };
    if (!cur.caseId) { st.stdN++; st.cnt[it.cat]++; }
    if (!cur.pre) { const a = lpOf(st); addResp(a, it.b, got / max); Object.assign(st, summarize(a)); }
    rec.th = Math.round(st.th * 1000) / 1000; rec.se = Math.round(st.se * 1000) / 1000;
    st.items.push(rec); st.cur = null;
    return check(st);
  }

  function finish(st, reason, pass) { st.done = { reason, pass, n: st.items.length, th: st.th, se: st.se }; return st.done; }
  function check(st) {
    const n = st.items.length, cfg = st.cfg;
    if (n >= cfg.max) return finish(st, "max", st.th >= PASS);
    if (n >= cfg.min) { const { lo, hi } = interval(st); if (lo > PASS) return finish(st, "ci", true); if (hi < PASS) return finish(st, "ci", false); }
    return null;
  }
  /* The clock reached zero. */
  function timeUp(st) { return st.done || (st.items.length < st.cfg.min ? finish(st, "time-min", false) : finish(st, "time", st.th >= PASS)); }
  /* She ended the exam herself: no result is given. */
  function quit(st) { return st.done || finish(st, "quit", false); }
  const remaining = st => st.cfg.minutes * 60000 - st.elapsed;

  return { PASS, Z, MODES, NEXT_GEN, GRID, levelOf, buildPool, create, next, answer, timeUp, quit, remaining, interval, lpOf, summarize, makeSchedule };
})();
if (typeof module === "object" && module.exports) module.exports = MockEngine;
