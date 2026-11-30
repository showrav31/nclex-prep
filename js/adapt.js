/* The adaptive part of the app: weakness score, "Focus next", the daily plan, spaced review of missed questions, the placement quiz
   and the weekly review. Pure logic on plain data (no screen code, no globals), so tests/test-adapt.js can check it with fixed examples.
   js/progress.js feeds it from S and draws the screens.

   WEAKNESS SCORE of a topic = (1 - smoothed accuracy) x category weightMid x uncertainty
     smoothed accuracy = (right + K x prior) / (answered + K)          K = 3 pretend answers
       prior = category accuracy (smoothed, from all her answers in that category; 60% if none)
               + her rating (Weak -15 points, OK 0, Confident +15 points)
               - 3 points for each missed question of this topic that is not fixed yet (at most 10 points)
     uncertainty = 1 + 1 / (1 + answered / 4)     (2.0 with no answers, 1.5 after 4, 1.25 after 12, about 1.1 after 36)
   So a topic with few answers is judged mostly by its prior and counts double: untested topics rank high, and a topic that has been
   practised and answered well drops down. The weight makes a topic worth more when its category is a bigger part of the exam. */
const Adapt = (() => {
  const PRIOR_ACC = 0.6, PRIOR_K = 3, CAT_K = 2;
  const RATING_SHIFT = { 1: -0.15, 2: 0, 3: 0.15 };
  const REVIEW_STEPS = [1, 3, 7, 14]; // a missed question comes back after 1, 3, 7 and 14 days (each counted from the last review)
  /* Daily question target by phase (data/plan.json phase id): [lowest, highest]; she gets more of the range with more study time. */
  const PHASE_Q = { "phase-foundation": [10, 20], "phase-questions": [30, 50], "phase-intensive": [75, 100], "phase-final": [40, 60] };
  const PHASE_Q_BY_INDEX = [[10, 20], [30, 50], [75, 100], [40, 60]];
  const WEAK_ONLY = { "phase-final": true }; // Phase 4: weak areas only (no review set from stronger topics)

  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const pad = n => String(n).padStart(2, "0");
  const utc = d => { const [y, m, dd] = d.split("-").map(Number); return Date.UTC(y, m - 1, dd); };
  const addDays = (d, n) => { const t = new Date(utc(d) + n * 864e5); return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`; };
  const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 864e5); // b - a
  const weekday = d => new Date(utc(d)).getUTCDay(); // 0 = Sunday
  const pct = x => Math.round(x * 100);
  const weekStart = d => addDays(d, -((weekday(d) + 6) % 7)); // the Monday of that day's week
  const lastWeekEnd = d => addDays(weekStart(d), -1);         // the Sunday before that day's week

  /* ---------- weakness score ---------- */
  const catAccuracy = st => ((st && st.c || 0) + CAT_K * PRIOR_ACC) / ((st && st.n || 0) + CAT_K);
  const uncertainty = n => 1 + 1 / (1 + n / 4);

  /* ctx: {cats: [{id, weight, topics: [topicId]}], stat: {catId: {n, c}}, topicStat: {topicId: {n, c}}, lv: {topicId: 1|2|3}, unresolved: {topicId: count}}
     Returns every topic, highest weakness first (ties: bigger weight, then id, so the order never jumps around). */
  function rank(ctx) {
    const out = [];
    ctx.cats.forEach(cat => {
      const p0 = catAccuracy(ctx.stat && ctx.stat[cat.id]);
      cat.topics.forEach(id => {
        const ts = (ctx.topicStat && ctx.topicStat[id]) || { n: 0, c: 0 }, lv = ctx.lv && ctx.lv[id] || 0, unres = ctx.unresolved && ctx.unresolved[id] || 0;
        const prior = clamp(p0 + (RATING_SHIFT[lv] || 0) - Math.min(0.1, 0.03 * unres), 0.05, 0.95);
        const acc = (ts.c + PRIOR_K * prior) / (ts.n + PRIOR_K), U = uncertainty(ts.n);
        out.push({ topic: id, cat: cat.id, weight: cat.weight, n: ts.n, c: ts.c, lv, unres, prior, acc, U, score: (1 - acc) * cat.weight * U });
      });
    });
    return out.sort((a, b) => b.score - a.score || b.weight - a.weight || (a.topic < b.topic ? -1 : 1));
  }
  /* One line that says why a topic is on the list. */
  function reason(r) {
    const w = `${r.weight}% of the exam`, parts = [];
    if (!r.n) parts.push(r.lv === 1 ? "You rated it Weak and haven't practised it yet" : r.lv === 3 ? "Rated Confident, but not tested in questions yet" : "Not tested in questions yet");
    else parts.push(`${r.c} of ${r.n} right (${pct(r.c / r.n)}%)` + (r.lv === 1 ? ", rated Weak" : ""));
    if (r.unres) parts.push(`${r.unres} missed question${r.unres === 1 ? "" : "s"} to fix`);
    parts.push(w);
    return parts.join(" · ");
  }

  /* ---------- spaced review of missed questions ---------- */
  /* entry: {s: step 0-3, due: "YYYY-MM-DD"} or null. A miss (new or repeated) starts again: back tomorrow.
     A right answer when it is due (or late) moves it on: 3 days, 7 days, 14 days, then it is retired (null).
     A right answer before it is due changes nothing. A right answer to a question that is not in the queue changes nothing. */
  function nextReview(entry, ok, today) {
    if (!ok) return { s: 0, due: addDays(today, REVIEW_STEPS[0]) };
    if (!entry) return null;
    if (entry.due > today) return entry;
    const s = entry.s + 1;
    return s >= REVIEW_STEPS.length ? null : { s, due: addDays(today, REVIEW_STEPS[s]) };
  }
  /* ids that are due today or overdue, most overdue first */
  function dueIds(review, today) {
    return Object.keys(review || {}).filter(id => review[id].due <= today).sort((a, b) => review[a].due < review[b].due ? -1 : review[a].due > review[b].due ? 1 : a < b ? -1 : 1);
  }

  /* ---------- the daily plan ---------- */
  function phaseIndex(today, phases) {
    if (!phases.length) return 0;
    let idx = 0;
    phases.forEach((p, i) => { if (today >= p.start) idx = i; });
    return idx; // before the first phase: Phase 1; after the last: the last
  }
  function target(phase, i, minutes) {
    const [lo, hi] = (phase && PHASE_Q[phase.id]) || PHASE_Q_BY_INDEX[Math.min(i, 3)];
    const f = clamp(((minutes || 30) - 15) / 75, 0, 1); // 15 min = the lowest number of the range, 90 min or more = the highest
    return Math.round(lo + f * (hi - lo));
  }
  /* How many of the day's questions come from each source. Missed questions that are due fill up to 25% (the rest wait for another day,
     so nothing piles up); about 20% is review of stronger topics (not in the last phase, and only if she has some); the rest is weak topics. */
  function split(T, dueAvailable, hasReviewPool, weakOnly) {
    const dueN = Math.min(dueAvailable, Math.round(T * 0.25)), reviewN = weakOnly || !hasReviewPool ? 0 : Math.round(T * 0.2);
    return { dueN, reviewN, weakN: Math.max(0, T - dueN - reviewN) };
  }
  /* Picks the actual questions. qs: [{id, topic}], ranked: rank() result, seen: {questionId: "YYYY-MM-DD" last answered}, due: ids due today,
     counts: split() result, excl: ids already answered today (or any Set-like object with .has). Returns {ids, due, weak, review, weakTopics}. */
  function pickQuestions(qs, ranked, seen, due, counts, excl) {
    const used = new Set(), byTopic = {}, qById = {};
    qs.forEach(q => { (byTopic[q.topic] = byTopic[q.topic] || []).push(q.id); qById[q.id] = q; });
    const fresh = id => !used.has(id) && !(excl && excl.has && excl.has(id));
    const seenOrder = (a, b) => ((seen[a] ? 1 : 0) - (seen[b] ? 1 : 0)) || ((seen[a] || "") < (seen[b] || "") ? -1 : (seen[a] || "") > (seen[b] || "") ? 1 : 0) || (a < b ? -1 : 1);
    const roundRobin = (topics, n, filter, order) => {
      const queues = topics.map(t => (byTopic[t] || []).filter(filter).sort(order)), out = [];
      for (let i = 0; out.length < n && queues.some(q => q.length); i++) { const q = queues[i % queues.length]; if (q.length) { const id = q.shift(); if (fresh(id)) { used.add(id); out.push(id); } } }
      return out;
    };
    const dueList = due.filter(id => qById[id] && fresh(id)).slice(0, counts.dueN); dueList.forEach(id => used.add(id));
    const answered = ranked.filter(r => r.n > 0);
    const strongTopics = answered.slice().reverse().filter(r => r.score < ranked[Math.floor(ranked.length / 2)].score).map(r => r.topic).slice(0, 12);
    const weakTopics = ranked.slice(0, clamp(Math.ceil(counts.weakN / 3), 3, 8)).map(r => r.topic);
    const reviewList = counts.reviewN ? roundRobin(strongTopics, counts.reviewN, id => !!seen[id], (a, b) => (seen[a] < seen[b] ? -1 : seen[a] > seen[b] ? 1 : a < b ? -1 : 1)) : [];
    let weakList = roundRobin(weakTopics, counts.weakN + (counts.reviewN - reviewList.length), () => true, seenOrder);
    if (weakList.length < counts.weakN) weakList = weakList.concat(roundRobin(ranked.map(r => r.topic), counts.weakN - weakList.length, () => true, seenOrder)); // pools short: go further down the list
    return { ids: dueList.concat(weakList, reviewList), due: dueList, weak: weakList, review: reviewList, weakTopics };
  }

  /* ---------- placement quiz: n questions across the categories by weight, mixed difficulty, one question per topic first ---------- */
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function quotas(cats, n) { // largest remainder: the counts add up to exactly n
    const total = cats.reduce((a, c) => a + c.weight, 0), raw = cats.map(c => c.weight / total * n), q = raw.map(Math.floor);
    cats.map((c, i) => ({ i, r: raw[i] - q[i], w: c.weight })).sort((a, b) => b.r - a.r || b.w - a.w || a.i - b.i).slice(0, n - q.reduce((a, b) => a + b, 0)).forEach(x => q[x.i]++);
    return q;
  }
  function placement(cats, qs, n, seed) {
    const rnd = rng(seed), q = quotas(cats, n), out = [], want = [3, 2, 4]; let k = 0; // wanted difficulty cycles 3, 2, 4 (the middle first)
    const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    cats.forEach((cat, ci) => {
      const mine = qs.filter(x => x.cat === cat.id), byTopic = {};
      mine.forEach(x => { (byTopic[x.topic] = byTopic[x.topic] || []).push(x); });
      const topics = shuffle(Object.keys(byTopic)), picked = new Set();
      for (let i = 0; picked.size < Math.min(q[ci], mine.length) && i < 1000; i++) {
        const pool = byTopic[topics[i % topics.length]].filter(x => !picked.has(x.id)); if (!pool.length) continue;
        const d = want[k++ % want.length];
        const best = pool.map(x => ({ x, gap: Math.abs((x.d || 3) - d) + rnd() * 0.01 })).sort((a, b) => a.gap - b.gap)[0].x;
        picked.add(best.id);
      }
      out.push(...picked);
    });
    return shuffle(out);
  }

  /* ---------- weekly review (Sunday) ---------- */
  /* daily: {"YYYY-MM-DD": {n, c, g, cats: {catId: [n, c]}}}. "This week" = the 7 days ending `today` (the app passes the Sunday that ended the last full
   Monday-to-Sunday week), compared with the 7 days before. */
  function weekly(daily, today, minutesByDay) {
    const sum = (from, to) => {
      const r = { n: 0, c: 0, days: 0, g: 0, min: 0, cats: {} };
      for (let i = from; i <= to; i++) {
        const d = addDays(today, -i), x = daily && daily[d]; r.min += minutesByDay ? (minutesByDay[d] || 0) : 0;
        if (!x || !x.n) continue;
        r.n += x.n; r.c += x.c; r.g += x.g || 0; r.days++;
        Object.entries(x.cats || {}).forEach(([id, v]) => { const t = r.cats[id] || (r.cats[id] = [0, 0]); t[0] += v[0]; t[1] += v[1]; });
      }
      return r;
    };
    const now = sum(0, 6), prev = sum(7, 13), improved = [], slipped = [], steady = [];
    Object.keys(now.cats).forEach(id => {
      const a = now.cats[id], b = prev.cats[id];
      if (!b || a[0] < 4 || b[0] < 4) return;
      const delta = a[1] / a[0] - b[1] / b[0], row = { cat: id, now: pct(a[1] / a[0]), prev: pct(b[1] / b[0]), delta: Math.round(delta * 100) };
      (delta >= 0.05 ? improved : delta <= -0.05 ? slipped : steady).push(row);
    });
    const byDelta = (x, y) => y.delta - x.delta;
    return { now, prev, improved: improved.sort(byDelta), slipped: slipped.sort(byDelta).reverse(), steady };
  }

  return { PRIOR_ACC, PRIOR_K, CAT_K, REVIEW_STEPS, PHASE_Q, WEAK_ONLY, catAccuracy, uncertainty, rank, reason, nextReview, dueIds, phaseIndex, target, split, pickQuestions, quotas, placement, weekly, addDays, daysBetween, weekday, weekStart, lastWeekEnd };
})();
if (typeof module === "object" && module.exports) module.exports = Adapt;
