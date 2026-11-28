// Unit tests for the adaptive logic (js/adapt.js) with fixed example data: weakness score, spaced review, daily plan, placement quiz, weekly review.
//   node tests/test-adapt.js
const fs = require("fs"), path = require("path");
const A = require(process.env.ADAPT_JS || "../js/adapt.js"); // (ADAPT_JS lets a mutation test point at a deliberately broken copy)
const root = path.join(__dirname, "..");
const read = f => JSON.parse(fs.readFileSync(path.join(root, f), "utf8"));
let failed = 0;
const check = (ok, msg) => { console.log((ok ? "✔ " : "✘ ") + msg); if (!ok) failed++; };
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;

const syl = read("data/syllabus.json"), plan = read("data/plan.json");
const cats = syl.categories.map(c => ({ id: c.id, weight: c.weightMid, topics: c.topics.map(t => t.id) }));
const W = Object.fromEntries(cats.map(c => [c.id, c.weight])), catOfTopic = Object.fromEntries(cats.flatMap(c => c.topics.map(t => [t, c.id])));
const T = { adv: "management-of-care--advocacy", dose: "pharmacological-parenteral--dosage-calculations", hep: "pharmacological-parenteral--high-alert-medications".replace("high-alert-medications", "medication-administration"), fluid: "physiological-adaptation--fluid-and-electrolyte-imbalances", mocTopic: "management-of-care--client-rights" };
const empty = () => ({ cats, stat: {}, topicStat: {}, lv: {}, unresolved: {} });
const by = (list, t) => list.find(r => r.topic === t);

// ---- 1. the weakness score, worked out by hand
{
  const r = A.rank(empty()), a = by(r, T.adv); // an untested topic in a category worth 18%
  check(near(a.acc, 0.6) && near(a.U, 2) && near(a.score, 0.4 * 18 * 2), `a new user's untested topic: smoothed accuracy 0.60, uncertainty 2.0, score (1 - 0.6) x 18 x 2 = ${a.score.toFixed(2)}`);
  check(r.length === 82, "every one of the 82 topics gets a score");

  // 2 of 8 right in a category where she has answered nothing else: prior 0.6, acc = (2 + 3 x 0.6) / (8 + 3)
  const c1 = empty(); c1.topicStat[T.dose] = { n: 8, c: 2 };
  const d = by(A.rank(c1), T.dose), acc = (2 + 3 * 0.6) / 11, U = 1 + 1 / (1 + 8 / 4);
  check(near(d.acc, acc) && near(d.U, U) && near(d.score, (1 - acc) * 16 * U), `2 of 8 right in Dosage Calculations (16%): accuracy ${acc.toFixed(3)}, uncertainty ${U.toFixed(2)}, score ${d.score.toFixed(2)}`);

  // the category's own accuracy is the prior: 30 of 60 right in Pharmacological = (30 + 2 x 0.6) / 62
  const c2 = empty(); c2.stat["pharmacological-parenteral"] = { n: 60, c: 30 };
  const p0 = (30 + 2 * 0.6) / 62, e = by(A.rank(c2), T.dose);
  check(near(e.prior, p0) && near(e.acc, (0 + 3 * p0) / 3), `an untested topic starts from its category's accuracy (${p0.toFixed(3)})`);

  // her rating moves the prior by 15 points (and fades as real answers arrive)
  const cw = empty(); cw.lv[T.adv] = 1; const cc = empty(); cc.lv[T.adv] = 3;
  check(near(by(A.rank(cw), T.adv).prior, 0.45) && near(by(A.rank(cc), T.adv).prior, 0.75) && by(A.rank(cw), T.adv).score > by(A.rank(empty()), T.adv).score && by(A.rank(cc), T.adv).score < by(A.rank(empty()), T.adv).score, "rating Weak lowers the prior to 0.45, Confident raises it to 0.75: Weak ranks higher, Confident lower");
  const big = empty(); big.lv[T.adv] = 1; big.topicStat[T.adv] = { n: 60, c: 54 };
  check(by(A.rank(big), T.adv).acc > 0.85, "a Weak rating does not hide 54 of 60 right: the answers take over");

  // missed questions that are not fixed lower the prior by 3 points each, at most 10 points
  const cm = empty(); cm.unresolved[T.adv] = 2; const cm9 = empty(); cm9.unresolved[T.adv] = 9;
  check(near(by(A.rank(cm), T.adv).prior, 0.54) && near(by(A.rank(cm9), T.adv).prior, 0.5), "each unfixed missed question costs 3 points of prior (never more than 10)");

  // more answers = less uncertainty; untested topics rank above well-practised strong ones
  check(A.uncertainty(0) > A.uncertainty(4) && A.uncertainty(4) > A.uncertainty(12) && A.uncertainty(12) > A.uncertainty(36) && near(A.uncertainty(0), 2) && near(A.uncertainty(4), 1.5), "uncertainty is 2.0 with no answers, 1.5 after 4, and keeps shrinking");
  const mix = empty(); mix.topicStat[T.adv] = { n: 20, c: 19 };
  const rr = A.rank(mix); check(rr.findIndex(x => x.topic === T.adv) > 60, "a topic answered 19 of 20 right sinks far down the list (untested topics outrank it)");
  // weight: the same record in a heavier category scores higher
  const wt = empty(); wt.topicStat[T.adv] = { n: 10, c: 5 }; wt.topicStat["health-promotion--self-care"] = { n: 10, c: 5 };
  const w1 = A.rank(wt); check(by(w1, T.adv).score > by(w1, "health-promotion--self-care").score && near(by(w1, T.adv).score / by(w1, "health-promotion--self-care").score, 18 / 9), "the same 5 of 10 scores twice as high in a category worth 18% as in one worth 9%");
  check(JSON.stringify(A.rank(empty()).map(x => x.topic)) === JSON.stringify(A.rank(empty()).map(x => x.topic)), "the order is stable (ties are broken by weight and id)");
  check(A.reason(by(A.rank(empty()), T.adv)).includes("Not tested") && A.reason(by(A.rank(c1), T.dose)).includes("2 of 8 right (25%)") && A.reason(by(A.rank(cm), T.adv)).includes("2 missed questions to fix"), "each reason is one line that says why: not tested / 2 of 8 right (25%) / missed questions to fix");
}

// ---- 2. a brand-new user
{
  const r = A.rank(empty());
  check(r.slice(0, 5).every(x => x.cat === "management-of-care"), "a brand-new user's top 5 are all in the biggest category (Management of Care, 18%)");
  const phases = plan.phases, i = A.phaseIndex("2026-11-28", phases), ph = phases[i];
  check(i === 0 && ph.id === "phase-foundation", "before the first phase starts, the plan uses Phase 1 (Foundation)");
  const t = A.target(ph, i, 30), cnt = A.split(t, 0, false, false);
  check(t === 12 && cnt.dueN === 0 && cnt.reviewN === 0 && cnt.weakN === 12, `Phase 1 with 30 minutes a day: ${t} questions, all from weak topics (no review pool yet, nothing due)`);
  const qs = cats.flatMap(c => c.topics.map(tp => [0, 1, 2].map(k => ({ id: `q-${tp}-${k}`, topic: tp })))).flat();
  const picks = A.pickQuestions(qs, r, {}, [], cnt, new Set());
  check(picks.ids.length === 12 && new Set(picks.ids).size === 12 && picks.weak.length === 12 && picks.review.length === 0 && picks.due.length === 0, "the plan finds 12 different questions, all from the top weak topics");
  check(new Set(picks.ids.map(id => qs.find(q => q.id === id).topic)).size >= 3, "spread over at least 3 topics");
}

// ---- 3. phase-aware targets sized by study time
{
  const P = plan.phases;
  const t = (i, m) => A.target(P[i], i, m);
  check(t(0, 15) === 10 && t(0, 90) === 20 && t(0, 30) >= 10 && t(0, 30) <= 20, "Phase 1: 10 to 20 questions (15 min = 10, 90 min = 20)");
  check(t(1, 15) === 30 && t(1, 90) === 50, "Phase 2: 30 to 50");
  check(t(2, 15) === 75 && t(2, 90) === 100 && t(2, 60) > 75 && t(2, 60) < 100, "Phase 3: 75 to 100");
  check(t(3, 15) >= 1 && A.WEAK_ONLY["phase-final"] && A.split(50, 5, true, true).reviewN === 0, "Phase 4: weak areas only (no review set)");
  check([0, 1, 2, 3].every(i => t(i, 45) >= t(i, 30) && t(i, 60) >= t(i, 45)), "more study time never shrinks the target");
  check(A.phaseIndex("2027-07-01", P) === 1 && A.phaseIndex("2028-02-10", P) === 2 && A.phaseIndex("2028-06-01", P) === 3 && A.phaseIndex("2030-01-01", P) === 3, "the phase follows the date from data/plan.json (and stays in Phase 4 after the last date)");
  const s = A.split(30, 3, true, false);
  check(s.dueN === 3 && s.reviewN === 6 && s.weakN === 21, "30 questions with 3 missed ones due: 21 weak (70%), 6 review (20%), 3 missed (10%)");
  const s2 = A.split(30, 20, true, false);
  check(s2.dueN === 8 && s2.dueN + s2.reviewN + s2.weakN === 30, "with 20 missed questions due, only 8 (25%) go into today: the rest wait, the day does not grow");
}

// ---- 4. spaced review: 1, 3, 7 and 14 days
{
  let e = A.nextReview(null, false, "2026-11-01");
  check(e.s === 0 && e.due === "2026-11-02", "a miss on Nov 1 comes back on Nov 2 (after 1 day)");
  e = A.nextReview(e, true, "2026-11-02"); check(e.s === 1 && e.due === "2026-11-05", "right on Nov 2: back on Nov 5 (3 days)");
  e = A.nextReview(e, true, "2026-11-05"); check(e.s === 2 && e.due === "2026-11-12", "right on Nov 5: back on Nov 12 (7 days)");
  e = A.nextReview(e, true, "2026-11-12"); check(e.s === 3 && e.due === "2026-11-26", "right on Nov 12: back on Nov 26 (14 days)");
  check(A.nextReview(e, true, "2026-11-26") === null, "right on Nov 26: all four reviews passed, it is retired");
  const late = A.nextReview({ s: 0, due: "2026-11-02" }, true, "2026-11-10");
  check(late.s === 1 && late.due === "2026-11-13", "a review done late (Nov 10 instead of Nov 2) counts from the day she really did it");
  const early = { s: 1, due: "2026-11-05" };
  check(A.nextReview(early, true, "2026-11-03") === early, "a right answer before the due date changes nothing");
  const again = A.nextReview({ s: 2, due: "2026-11-12" }, false, "2026-11-13");
  check(again.s === 0 && again.due === "2026-11-14", "a miss at any stage starts again: back the next day");
  check(A.nextReview(null, true, "2026-11-01") === null, "a right answer to a question that was never missed schedules nothing");
  const rev = { b: { s: 0, due: "2026-11-27" }, a: { s: 0, due: "2026-11-20" }, c: { s: 1, due: "2026-11-29" }, d: { s: 0, due: "2026-11-20" } };
  check(JSON.stringify(A.dueIds(rev, "2026-11-28")) === JSON.stringify(["a", "d", "b"]), "due today or overdue only, most overdue first (ties by id)");
  check(A.REVIEW_STEPS.join() === "1,3,7,14", "the steps are 1, 3, 7 and 14 days");
  check(A.addDays("2026-12-30", 3) === "2027-01-02" && A.addDays("2028-02-28", 1) === "2028-02-29" && A.daysBetween("2026-11-14", "2026-11-28") === 14, "date arithmetic crosses month and year ends and leap days");
}

// ---- 5. a user with only mistakes (no answers counted yet)
{
  const c = empty(); c.unresolved[T.dose] = 2; c.unresolved[T.fluid] = 2; // 2 missed questions each
  const r = A.rank(c);
  const rd = by(r, T.dose), top = r.slice(0, 3).map(x => x.topic);
  check(near(rd.prior, 0.54) && rd.score > by(r, T.adv).score && top[0] === T.dose, `unfixed mistakes lift Dosage Calculations (${rd.score.toFixed(2)}) to the top, above an untested Management of Care topic (${by(r, T.adv).score.toFixed(2)})`);
  const otherPhys = A.rank(empty()).find(x => x.cat === "physiological-adaptation" && x.topic !== T.fluid);
  check(by(r, T.fluid).score > otherPhys.score, "and Fluid and Electrolyte Imbalances (2 missed questions) ranks above the untested topics in its own category");
  // their spaced review entries (from the migration): due the day after the last miss
  const mistakes = { "q-a": { last: "2026-11-20", fixed: false }, "q-b": { last: "2026-11-26", fixed: false }, "q-c": { last: "2026-11-20", fixed: true } };
  const review = {}; Object.entries(mistakes).forEach(([id, m]) => { if (!m.fixed) review[id] = { s: 0, due: A.addDays(m.last, 1) }; });
  check(JSON.stringify(A.dueIds(review, "2026-11-28")) === JSON.stringify(["q-a", "q-b"]) && !review["q-c"], "the migration puts each unfixed mistake in the review queue (due the day after) and skips fixed ones");
  const qs = [{ id: "q-a", topic: T.dose }, { id: "q-b", topic: T.fluid }, ...[0, 1, 2].map(k => ({ id: "x" + k, topic: T.adv })), ...[0, 1, 2, 3].map(k => ({ id: "y" + k, topic: T.dose }))];
  const cnt = A.split(12, 2, false, false), pk = A.pickQuestions(qs, r, {}, ["q-a", "q-b"], cnt, new Set());
  check(pk.due.join() === "q-a,q-b" && pk.ids.slice(0, 2).join() === "q-a,q-b" && pk.review.length === 0, "the plan starts with the two missed questions that are due, and has no review set (nothing answered yet)");
  check(!pk.weak.includes("q-a") && new Set(pk.ids).size === pk.ids.length, "a due question is never repeated in the weak-topic part");
}

// ---- 6. a user who skipped two weeks
{
  const today = "2026-11-28", last = "2026-11-14";
  const review = {}; for (let i = 0; i < 30; i++) review["m" + String(i).padStart(2, "0")] = { s: i % 3, due: A.addDays(last, 1 + (i % 7)) }; // all overdue
  const due = A.dueIds(review, today);
  check(due.length === 30, "30 missed questions are overdue after two weeks away");
  const ph = plan.phases[0], T0 = A.target(ph, 0, 30), cnt = A.split(T0, due.length, true, false);
  check(T0 === 12 && cnt.dueN === 3 && cnt.dueN + cnt.reviewN + cnt.weakN === 12, `today's plan is still just ${T0} questions (${cnt.dueN} missed ones, ${cnt.reviewN} review, ${cnt.weakN} weak): the two weeks do not pile up`);
  const daily = { "2026-11-10": { n: 20, c: 14, g: 0, cats: { "management-of-care": [10, 8], "pharmacological-parenteral": [10, 6] } }, "2026-11-14": { n: 10, c: 8, g: 1, cats: { "management-of-care": [10, 8] } } };
  const w = A.weekly(daily, today, {});
  check(w.now.n === 0 && w.now.days === 0 && w.improved.length === 0 && w.slipped.length === 0 && w.prev.n === 0, "the weekly review for a week with no study is empty and does not break (and the week before it is also empty)");
  const w2 = A.weekly(daily, "2026-11-15", { "2026-11-10": 30 });
  check(w2.now.n === 30 && w2.now.days === 2 && w2.now.g === 1 && w2.now.min === 30, "looking back from Nov 15 it counts the 2 study days (30 questions, 1 finished review, 30 timer minutes)");
  // a skipped plan day leaves nothing behind: yesterday's plan is simply replaced (checked in the browser test), and the target depends only on the phase and study time
  check(A.target(ph, 0, 30) === T0, "the target does not depend on how many days she skipped");
  check(A.weekday("2026-11-29") === 0 && A.weekday("2026-11-28") === 6, "Nov 29, 2026 is a Sunday (the weekly review day)");
}

// ---- 7. picking questions: weak topics first, review from stronger topics she has seen, nothing answered today
{
  const c = empty(); c.topicStat[T.adv] = { n: 20, c: 19 }; c.topicStat[T.dose] = { n: 10, c: 1 }; c.topicStat[T.fluid] = { n: 12, c: 11 };
  const r = A.rank(c), qs = cats.flatMap(k => k.topics.map(tp => [0, 1, 2, 3].map(i => ({ id: `${tp}#${i}`, topic: tp })))).flat();
  const seen = { [`${T.adv}#0`]: "2026-11-01", [`${T.adv}#1`]: "2026-11-10", [`${T.fluid}#0`]: "2026-11-05", [`${T.adv}#2`]: "2026-11-12" };
  const cnt = A.split(20, 0, true, false), done = new Set([`${T.dose}#0`]);
  const pk = A.pickQuestions(qs, r, seen, [], cnt, done);
  check(pk.ids.length === 20 && new Set(pk.ids).size === 20 && !pk.ids.includes(`${T.dose}#0`), "20 different questions, none answered already today");
  check(pk.review.length === 4 && pk.review.every(id => seen[id]) && pk.review[0] === `${T.adv}#0`, "the review set (20%) comes from strong topics she has answered before, the longest ago first");
  check(pk.weak.length === 16 && pk.weak.every(id => !pk.review.includes(id)) && pk.weak.filter(id => id.startsWith(T.dose)).length >= 1, "the weak set (the rest) is spread over the top weak topics, including Dosage Calculations");
  const p4 = A.pickQuestions(qs, r, seen, [], A.split(20, 0, true, true), new Set());
  check(p4.review.length === 0 && p4.weak.length === 20, "Phase 4 plan: weak areas only");
}

// ---- 8. placement quiz: 40 questions by weight, mixed difficulty
{
  const qs = []; fs.readdirSync(path.join(root, "data/questions")).filter(f => f.endsWith(".json")).forEach(f => read("data/questions/" + f).questions.forEach(q => qs.push({ id: q.id, cat: q.categoryId, topic: q.topicId, d: q.difficulty })));
  const quota = A.quotas(cats, 40);
  check(quota.reduce((a, b) => a + b, 0) === 40 && cats.every((c, i) => Math.abs(quota[i] - c.weight * 0.4) < 1), `40 questions split by exam weight: ${cats.map((c, i) => quota[i]).join(", ")} (sum 40, each within 1 of weight x 40)`);
  const ids = A.placement(cats, qs, 40, 12345), byId = Object.fromEntries(qs.map(q => [q.id, q]));
  check(ids.length === 40 && new Set(ids).size === 40, "40 different questions");
  const count = {}; ids.forEach(id => { count[byId[id].cat] = (count[byId[id].cat] || 0) + 1; });
  check(cats.every((c, i) => count[c.id] === quota[i]), "the per-category counts match the weights exactly");
  check(new Set(ids.map(id => byId[id].d)).size >= 3, "mixed difficulty (at least 3 levels): " + [...new Set(ids.map(id => byId[id].d))].sort().join(", "));
  check(new Set(ids.map(id => byId[id].topic)).size >= 30, `spread over many topics (${new Set(ids.map(id => byId[id].topic)).size} different topics)`);
  check(JSON.stringify(A.placement(cats, qs, 40, 12345)) === JSON.stringify(ids) && JSON.stringify(A.placement(cats, qs, 40, 999)) !== JSON.stringify(ids), "the same seed gives the same quiz, another seed a different one");
  check(new Set(ids.slice(0, 8).map(id => byId[id].cat)).size >= 4 && new Set(ids.slice(-8).map(id => byId[id].cat)).size >= 4, "categories are mixed through the quiz (at least 4 different categories among the first 8 and among the last 8), not in blocks");
}

// ---- 9. weekly review: what improved and what did not
{
  const today = "2026-11-29";
  const daily = {
    "2026-11-24": { n: 20, c: 16, g: 2, cats: { "management-of-care": [10, 9], "pharmacological-parenteral": [10, 7] } },
    "2026-11-27": { n: 10, c: 7, g: 0, cats: { "pharmacological-parenteral": [5, 2], "safety-infection-control": [5, 4] } },
    "2026-11-20": { n: 25, c: 16, g: 0, cats: { "management-of-care": [10, 5], "pharmacological-parenteral": [10, 7], "safety-infection-control": [5, 4] } }
  };
  const w = A.weekly(daily, today, { "2026-11-24": 40, "2026-11-27": 20 });
  check(w.now.n === 30 && w.now.c === 23 && w.now.days === 2 && w.now.g === 2 && w.now.min === 60 && w.prev.n === 25 && w.prev.c === 16, "this week: 30 questions, 23 right, 2 days, 2 finished reviews, 60 minutes; the week before: 16 of 25");
  check(w.improved.length === 1 && w.improved[0].cat === "management-of-care" && w.improved[0].prev === 50 && w.improved[0].now === 90, "improved: Management of Care 50% to 90%");
  check(w.steady.length === 1 && w.steady[0].cat === "safety-infection-control", "a category within 5 points either way is steady (Safety 80% to 80%)");
  check(w.slipped.length === 1 && w.slipped[0].cat === "pharmacological-parenteral" && w.slipped[0].now === 60 && w.slipped[0].prev === 70, "needs attention: Pharmacological and Parenteral 70% to 60%");
}

console.log(failed ? `\n${failed} check(s) FAILED` : "\nAll adaptive-logic checks passed");
process.exit(failed ? 1 : 0);
