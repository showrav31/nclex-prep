// Maintenance tool (not part of the app): rebalances where the right answer sits, so that students cannot guess from the position.
//   node tests/shuffle-options.js                      all question files in data/questions/ and the older data/questions.json
//   node tests/shuffle-options.js data/questions/x.json    only that file (balanced within the file)
// It permutes the options of every single-answer choice (mcq, each drop-down box, the bow-tie condition) so that the right answer lands in each
// position about equally often, spreads the right options of bow-tie actions/parameters, and shuffles select-all-that-apply options.
// The permutation is deterministic (seeded), keeps every option's explanation with it, and keeps the keys correct.
// tests/check-data.js fails when a bank has too many right answers in one position (see "answer patterns" there).
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const args = process.argv.slice(2);
const files = args.length ? args.map(f => path.resolve(f)) : [...fs.readdirSync(path.join(root, "data/questions")).filter(f => f.endsWith(".json")).sort().map(f => path.join(root, "data/questions", f)), path.join(root, "data/questions.json"), path.join(root, "data/casestudies.json")];

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const shuffled = (arr, r) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// target positions: for each option count n, positions come in blocks that contain every position once (balanced), in a seeded order
const counters = {};
function nextTarget(n, salt) {
  const c = counters[n] = (counters[n] || 0), block = Math.floor(c / n), r = rng(hash("block" + n + ":" + block + ":" + salt));
  counters[n]++;
  return shuffled([...Array(n).keys()], r)[c % n];
}
// moves the option at index `key` to position `target`; the other options keep their order. Returns the new order as a list of old indexes.
function moveTo(n, key, target) { const rest = [...Array(n).keys()].filter(i => i !== key); rest.splice(target, 0, key); return rest; }
const apply = (arr, order) => order.map(i => arr[i]);

let changed = 0;
for (const file of files) {
  const raw = JSON.parse(fs.readFileSync(file, "utf8")), legacy = !raw.categoryId && !raw.caseStudies;
  const salt = path.basename(file);
  const questions = raw.caseStudies ? raw.caseStudies.flatMap(c => c.questions) : raw.questions;
  for (const q of questions) {
    const r = rng(hash(q.id));
    if (q.type === "mcq") {
      const n = q.options.length, key = legacy ? q.answer[0] : q.key, order = moveTo(n, key, nextTarget(n, salt));
      q.options = apply(q.options, order);
      if (q.optionRationales) q.optionRationales = apply(q.optionRationales, order);
      if (legacy) q.answer = [order.indexOf(key)]; else q.key = order.indexOf(key);
    } else if (q.type === "sata") {
      const n = q.options.length, keys = legacy ? q.answer : q.key;
      let order, tries = 0;
      do { order = shuffled([...Array(n).keys()], r); tries++; const newKeys = keys.map(k => order.indexOf(k)).sort((a, b) => a - b); if (!newKeys.every((k, i) => k === i)) break; } while (tries < 20); // never leave the right answers as the first k options
      q.options = apply(q.options, order);
      if (q.optionRationales) q.optionRationales = apply(q.optionRationales, order);
      const newKeys = keys.map(k => order.indexOf(k)).sort((a, b) => a - b);
      if (legacy) q.answer = newKeys; else q.key = newKeys;
    } else if (q.type === "dropdown") {
      for (const b of q.blanks) { const n = b.options.length, order = moveTo(n, b.key, nextTarget(n, salt)); b.options = apply(b.options, order); b.key = order.indexOf(b.key); }
    } else if (q.type === "bowtie") {
      const c = q.condition, order = moveTo(c.options.length, c.key, nextTarget(c.options.length, salt));
      c.options = apply(c.options, order); c.optionRationales = apply(c.optionRationales, order); c.key = order.indexOf(c.key);
      for (const part of [q.actions, q.parameters]) {
        const n = part.options.length, newPos = shuffled([...Array(n).keys()], r).slice(0, part.keys.length).sort((a, b) => a - b);
        const rightOld = part.keys.slice().sort((a, b) => a - b), wrongOld = [...Array(n).keys()].filter(i => !rightOld.includes(i));
        const order2 = Array(n); rightOld.forEach((o, i) => order2[newPos[i]] = o); let w = 0; for (let p = 0; p < n; p++) if (order2[p] === undefined) order2[p] = wrongOld[w++];
        part.options = apply(part.options, order2); part.optionRationales = apply(part.optionRationales, order2); part.keys = newPos;
      }
    } else continue;
    changed++;
  }
  fs.writeFileSync(file, JSON.stringify(raw, null, 1) + "\n");
  console.log("shuffled", path.relative(root, file));
}
console.log(changed, "questions rebalanced");
