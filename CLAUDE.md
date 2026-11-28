# NCLEX-RN Study Dashboard — notes for Claude

## Project goal
This website is my wife's **main** place to prepare for the NCLEX-RN. She is a 4th-year nursing student in Bangladesh, sitting the exam around mid-2028, and will then work as an RN in Canada. She mostly uses her **Android phone**, sometimes on **slow internet**.

## Rules
- **Fast on a mid-range Android**: plain JS, no frameworks or big libraries, render only the visible screen. (Now: ~1.5 MB uncompressed; the syllabus is 168 KB, the eight question banks 118, 75, 102, 94, 101, 99, 148 and 89 KB and the case studies 299 KB, all compressing to about a quarter of that on GitHub Pages; ~0.4 s load with a 4× slower CPU.)
- **Dark mode**: use the colour tokens in `:root` (`var(--card)`, `var(--ink)` …), never hard-coded colours.
- **Mobile-first**: design for a small Android screen first, then scale up.
- **Simple and friendly** design, in **plain English**.
- **Works offline** (and loads fast on slow connections).
- **Never lose her saved progress**: don't rename or reset the `localStorage` key, migrate old data whenever its shape changes.
- **Clinically accurate content only**: if unsure, leave it out.

## Syllabus source (single source of truth)
- NCSBN 2026 NCLEX-RN Test Plan: https://nclex.com/files/2026_RN_Test%20Plan_English-F.pdf. Link to it; **don't commit the PDF**.
- The official data file is `source/nclex-2026-syllabus.json` (areas → categories → topics → learningPoints, plus activityStatements, integratedProcesses, clinicalJudgmentSteps, exam rules). **Never edit it.**
- `data/syllabus.json` is an **exact copy** of it (`tests/check-data.js` fails if they differ). If a new official file ever replaces the source, copy it over and keep every existing id.
- Expected counts (checked by tests): 4 areas, 8 categories, 82 topics, 511 learning points, 149 activity statements, 6 integrated processes, 6 clinical judgment steps.
- Overall syllabus progress is **weighted by each category's `weightMid`**: sum(weightMid × share of the category's topics rated Confident) ÷ sum(weightMid).

## Workflow (every task, permanent rule)
At the end of every task, without being asked:
1. **Test it**:
   - `node tests/check-data.js` checks the content: IDs, question → topic links, files cached by `sw.js`.
   - After any change to a question file, run `node tests/export-review-sheet.js` and commit the files in `review/` (the data test fails if they are stale).
   - `node tests/browser-test.js` loads the site locally under `/nclex-prep/` at a 360px phone size. It checks there are no console errors or sideways scrolling, tests the tabs, quiz, Back button and offline loading, and checks that saved progress from every older version still loads.
   - Add checks to these scripts when adding features.
2. **Bump `VERSION` in `sw.js`** (`v2` → `v3` …), so phones get the update.
3. **Open a pull request** into `main` with a short summary of what changed and what to test.
4. **Squash-merge it yourself and delete the branch.**
5. Tell the user what changed in **3–5 short lines**.

**Only skip the merge and ask first** if a test fails or the change is risky (e.g. it could lose saved progress, it removes content, or it is a large clinical-content change you're unsure of).

## Hosting
- **GitHub Pages**, deployed from branch `main`, root folder (`/`).
- Repo (public): https://github.com/showrav31/nclex-prep
- Live site: https://showrav31.github.io/nclex-prep/
- Not Cloudflare. No build step: files are served as-is (`.nojekyll` in the root disables Jekyll — keep it).

## Paths — always relative
The site lives under the `/nclex-prep/` subpath, not the domain root.
- Use relative URLs (`./app.js`, `icons/icon-192.png`), never root-absolute ones (`/app.js`).
- Service worker (when added): register with `navigator.serviceWorker.register('./sw.js', { scope: './' })`; cache relative URLs inside `sw.js`.
- Web manifest (when added): `"start_url": "./"`, `"scope": "./"`, relative icon `src` paths; link it with `<link rel="manifest" href="manifest.webmanifest">`.

## Never commit
- Secrets or API keys of any kind (`.env`, tokens, credentials).
- The NCSBN test plan PDF (copyrighted). Link to https://www.nclex.com/test-plans.page instead. `*.pdf` is gitignored.

## Must keep
- The NCSBN credit footer at the bottom of `index.html`: the exact line "Portions copyrighted by the National Council of State Boards of Nursing, Inc. All rights reserved." plus the note that the syllabus comes from the 2026 NCLEX-RN Test Plan and the site is not affiliated with NCSBN. (A test checks the copyright line.)

## Structure (no build step: plain files, served as-is)
- `index.html` — page shell: first-time setup, 5 screens (Home, Learn, Practice, Progress, More), bottom menu, NCSBN footer.
- `css/style.css` — mobile-first styles (base = small phone, `min-width` media queries scale up).
- `js/store.js` — saved progress: load, migrate, save, streak. Loaded before `app.js`.
- `js/app.js` — core: start-up, navigation (hash + Back button), bottom sheet, toast, Home, study plan, quiz, exam guide. Loads `data/*.json` at start-up.
- `js/syllabus.js` — syllabus screen: area → category → topic rows, the topic page (learning-point checklist, linked activity statements, note, "Practise this topic"), weighted progress, "About the test plan". Short category labels (`CAT_SHORT`) live here: add one for any new category.
- Study tools, one file each, loaded after `app.js`: `flashcards.js` (spaced repetition), `notes.js`, `mistakes.js`, `timer.js` (study timer + weekly chart), `badges.js`, `settings.js` (dark mode, text size, backup/restore, reset).
- `source/nclex-2026-syllabus.json` — the official syllabus data (never edit). Not cached by the service worker.
- `js/cases.js` — case studies (Practice > Cases): the case list, the exhibit tabs that grow as the case unfolds, the result screen (points per clinical judgment step, rationales), results saved in `S.cases`, and the Progress card with accuracy at each of the 6 steps. Loaded after `app.js`.
- `data/casestudies.json` — the 12 unfolding case studies (72 questions), see **Case studies** below. Listed in `DATA` in `js/app.js` and in `FILES` in `sw.js`.
- `js/qtypes.js` — question engine: loads/normalizes questions, draws all 10 question types (incl. numeric calculations), scoring and partial credit, "why each choice" review.
- `data/questions/<categoryId>.json` — the question bank for one category, in the new format (see **Question bank** below). Today `management-of-care.json` (64), `pharmacological-parenteral.json` (36), `physiological-adaptation.json` (44), `safety-infection-control.json` (39), `reduction-risk-potential.json` (40) and `health-promotion.json` (43), `psychosocial-integrity.json` (60) and `basic-care-comfort.json` (39 questions). Every one of the 82 topics now has questions. Add a file per category, and list it in `QUESTION_FILES` in `js/app.js` and in `FILES` in `sw.js`.
- `data/questions.json` — the 34 older questions (older, simpler format; still loaded and converted by `normQ`). Leave as is, apart from option order and wording changes made by `tests/shuffle-options.js` and the answer-pattern fixes.
- `data/legacy-topic-map.json` — old (pre-2026-syllabus) topic id → new id map, used by the v5 → v6 migration. Never edit it.
- `data/*.json` — content: `syllabus` (copy of the source), `questions`, `plan`, `canada`, `reference` (labs, drugs, isolation, high-alert meds, vital signs), `exam-guide`. Flashcard decks are built from `reference` + `exam-guide.priority`; each item's `id` is its card ID.
- `sw.js` — service worker for offline use. **Bump `VERSION` in `sw.js` whenever any app file changes**, and add new files to its `FILES` list.
- `js/ecg.js` — draws ECG rhythm strips as SVG (normal sinus, sinus tachycardia/bradycardia, atrial fibrillation, PVCs, ventricular tachycardia/fibrillation, asystole) for rhythm-recognition questions.
- `tests/` — `check-data.js` (content checks), `calc.js` (recomputes dosage calculations), `interpret.js` (ABG, lab-flag, vital-sign, GCS and ECG lookups used to double-check answers), `reference-ranges.js` (age-based ranges and growth / development tables, with sources in its comments), `shuffle-options.js` (maintenance tool that rebalances where the right answer sits), `export-review-sheet.js` (writes the review sheet, see below) and `browser-test.js` (Playwright, phone size; it also plays all 12 case studies on screen and checks the results, My mistakes, the Progress step card and the v6 → v7 migration). Not part of the app.
- `review/question-review.md` and `review/question-review.csv` — every question (including the older ones and the case-study questions, with their exhibits and scoring) in a readable sheet for a clinical reviewer: id, category, topic, type, stem, options, key, why each choice, rationale, needs-review label and reason, and empty "reviewer verdict" and "comments" columns. Questions marked needsReview come first. **Generated by `node tests/export-review-sheet.js`; `tests/check-data.js` fails when the files are out of date, so regenerate and commit them after any change to a question.**

## Saved progress (never lose it)
- One `localStorage` key: `nclexDash2`. Never rename it. Schema has a version field `v` (now **7**); when the shape changes, add a step to `migrate()` in `js/store.js` and a test case in `tests/browser-test.js`.
- Before each migration, a raw copy of the old data is kept in `nclexDash2_backup_v<old version>` (e.g. `_backup_v2`, `_backup_v3`). Old keys that can't be mapped are kept in `S.unmapped`, never dropped.
- Progress is saved by **fixed text IDs**, not by position. Syllabus ids come from the official file and look like `management-of-care--advocacy` (topic) or `…--p01` (learning point); they may contain `--`. Topic ratings `lv[topicId]`, learning points ticked `points[pointId]`, plan ticks `plan[taskId]`, Canada ticks `can[stepId]`, quiz stats `stat[catId]`, today's task `task.topic`, flashcards `cards[cardId]`, topic notes `notes[topicId]`, mistakes `mistakes[questionId]`, timer minutes `study[day][topicId]`, badges `badges[badgeId]`. Her own cards / free notes get generated IDs (`my-…`, `note-…`); data IDs must not use those prefixes.
- Everything she has is inside that one object, so **backup/restore** (More → Backup) covers it all. Any new feature must store its data in `S` too. Restore and reset keep a safety copy (`nclexDash2_before_import`, `nclexDash2_before_reset`).
- Mistakes store a copy of the question stem and rationale, so they survive question edits or removal.
- Every category, topic, learning point, phase, plan task, Canada step and question in `data/*.json` has an `id` (lowercase words with dashes, e.g. `q-pharm-heparin-antidote`). Questions link to a topic by `topic: "<official topicId>"`.
- **Schema v7** only adds `cases: {}` (case-study results by case id: `{n, last: {at, got, max, steps[6]}, best}`); nothing is changed or dropped, and the raw v6 data is kept in `nclexDash2_backup_v6`.
- **Schema v6** moved everything from the old topic ids (`moc-delegation` …) to the official ids. Ratings, notes, timer minutes, mistakes, today's task and quiz stats were mapped by `LEGACY_V5` (a frozen copy of `data/legacy-topic-map.json` inside `js/store.js`; a test checks they agree). Where two old topics became one, the lower rating wins and notes are joined. Anything unmatched is kept in `S.unmapped.v6`; a note on an unmatched topic becomes a free note.

## Question bank
Question files `data/questions/<categoryId>.json` look like `{ "categoryId": "...", "quotas": {...}, "questions": [ ... ] }`. **Quotas**: every topic needs at least 4 questions by default. When a request asks for other numbers, the file carries `quotas: {topicId: n}` (n may be 0 for a topic that was not asked for); the test then requires exactly that many per topic and `min(n, number of learning points)` different first learning points. Safety and Infection Control uses quotas (8, 8, 4, 3, 3, 3, 3, 2, 2 and 3 for Ergonomic Principles) Reduction of Risk Potential (4, 4, 6, 4, 6, 4, 6, 6) and Health Promotion (4, 8, 6, 6, 4, 3, 5, 3, 4) Psychosocial Integrity (4, 4, 5, 4, 3, 3, 3, 3, 4, 8, 3, 3, 3, 2, 5, 3) and Basic Care and Comfort (4, 6, 6, 8, 8, 4, 3). A file may also carry `minFirstPoints: {topicId: n}` when a topic's questions legitimately concentrate on fewer learning points (Aging Process uses 2). Every question has:
`id` (stable, `q-…`), `categoryId`, `topicId`, `secondaryTopicIds[]`, `learningPointIds[]` (official ids; the first is the main one), `cjStep` (a clinical judgment step id or `null`), `integratedProcess` (id), `type`, `difficulty` (1 to 5), `stem`, optional `exhibit` (`{title, text}` or `{title, columns, rows}`), `rationale` (why the key is right), `needsReview` (true/false; when true also `reviewKind` and `reviewNote`, see below). Optional: `caseStudy: {id: "cs-…", step: 1..6}` (marks a question as a building block for a later case study; `step` must match its `cjStep`, e.g. 1 = recognize-cues), `checks[]` (see **Interpretation checks**).
Type fields:
- `mcq`: `options[]`, `key` (index), `optionRationales[]` (one per option).
- `sata`: `options[]`, `key` (array of indexes), `optionRationales[]`.
- `matrix`: `cols[]`, `rows[{text, key (column index), why}]`.
- `trend`: like `matrix`, plus a required `exhibit` table of data over time.
- `dropdown`: `template` with `{1}`, `{2}`…, `blanks[{options[], key, why}]`.
- `highlight`: `segments[]`; plain text is `{text}`, tappable text is `{text, key: true|false, why}`.
- `dragdrop`: `mode: "order"` with `items[{text, why}]` shown in a mixed order and `key[]` (key[position] = index of the item that belongs there); or `mode: "sort"` with `bins[]` and `items[{text, key (bin index), why}]`.
- `bowtie`: `condition`, `actions`, `parameters`, each `{prompt, options[], key|keys[], optionRationales[]}` (1 condition, 2 actions, 2 parameters).
- `numeric` (calculation, not a Next Gen type): she types a number. Fields: `unit`, `key` (number), `rounding: {decimals, rule}` (the `rule` sentence, e.g. "Round to one decimal place.", must also appear in the `stem`), `calc: {formula, inputs{}, steps[{name, label, expr, value, show}], result}`, `commonErrors[{expr, value, why}]` (typical wrong answers; `why` completes "you …").
  Accepted answers: the key, or any more precise number that rounds to the key under `rounding.decimals` (half up). A decimal comma is read as a point.
`exhibit` may hold `text`, a table (`columns`, `rows`) and/or an ECG strip `ecg: {rhythm, rate, seed?}`. In `matrix`/`trend` `rows` and in `dragdrop` sort `items`, an entry may also carry its own `ecg` (shown as a card with the strip). Questions with 4 or more choices are drawn as cards instead of a table (phone width).
**Tables that must fit a phone**: for trend tables put the unit pair in the row label and keep cells short, e.g. label `PaCO₂, mmHg [kPa]` with cell `78 [10.4]`, or label `HCO₃⁻ (mmol/L)` with cell `33`. The tests expand these and verify the conversion.
Text is plain; `**bold**` is allowed. Question ids are stable: **never change or reuse one** (My mistakes is keyed by it).
**Partial credit** (in `scoreQ`, `js/qtypes.js`): mcq all-or-nothing; sata and highlight plus/minus (+1 right, −1 wrong, min 0); matrix, trend, sort 1 point per row/item; dropdown 1 per box; order 1 per item in the right place; bowtie 1 per right choice out of 5 (wrong choices score 0). numeric all-or-nothing. A question counts as correct only when every point is earned.
**Dosage calculations are verified by code.** `tests/calc.js` recomputes every `calc` (steps use only numbers, + − × ÷, brackets and names from `inputs` or earlier steps; nothing else is evaluated) and `tests/check-data.js` fails if a step value, the "working" text (`show`), the key, a rounding rule or a common error is wrong. Never type `value`/`show` by hand: build them with `calc.runCalc` (the question-writing tool does). Don't use an exact answer that sits on a rounding boundary (e.g. 2.5 to a whole number). Cover unit conversions (mg/mcg/g, mL/L, kg/lb), weight-based doses, mL/h and gtt/min, and say the rounding rule in the stem ("Round only the final answer").
**Unit pairs are checked too**: any "X mmol/L [Y mg/dL]", "X °C [Y °F]", "X ng/mL [Y nmol/L]", "X g/L [Y g/dL]" or "X mmol/L [X mEq/L]" in a question must be arithmetically right (the test scans all question text).
**Interpretation checks** (`checks[]`, verified by `tests/check-data.js` with the lookups in `tests/interpret.js`; never skip them for ABG, lab-value or ECG questions):
- `{kind:"abg", pH, paco2, hco3, primary, compensation?, ref?}`: the lookup (pH 7.35–7.45, PaCO₂ 35–45 mmHg [4.7–6.0 kPa], HCO₃⁻ 22–26 mmol/L) must give the same primary disorder and compensation; the numbers must appear in the question text (pH to 2 decimals, `N mmHg`, `N mmol/L`); `ref` (`key`, `rows.N`, `blanks.N`, `items.N`) says which keyed answer must name it.
- `{kind:"lab", name, value, flag, ref?}`: low/normal/high against the adult ranges in `interpret.js`; values too close to a limit are rejected as ambiguous.
- `{kind:"vital", name, value, flag, ref?}`: adult resting vital signs (`hr`, `rr`, `sbp`, `dbp`, `temp` in °C, `spo2`) as low/normal/high against `VITAL_RANGES` in `interpret.js`; the value must appear in the question text.
- `{kind:"gcs", e, v, m, total, severity?, what?, ref?}`: Glasgow Coma Scale; eye 1–4 + verbal 1–5 + motor 1–6 must equal `total` (13–15 mild, 9–12 moderate, 3–8 severe); the question must show `E2`, `V3`, `M5`-style parts; with `ref` the keyed answer must say the total (or the severity when `what: "severity"`).
- Age-based checks (tables and sources in `tests/reference-ranges.js`): `{kind:"peds-vital", ageMonths, ageText, name: hr|rr|sbp, value, flag, ref?}` (each age group has a clearly-normal core and an outer limit; a value in the grey zone between them is rejected, so use clearly normal or clearly abnormal values; the child's age text must appear in the question); `{kind:"fhr", baseline, flag}` (110–160 beats/min); `{kind:"weight-milestone", milestone: double|triple, birthKg, value, ageMonths}`; `{kind:"newborn-weight", birthG, weightG, day, status: expected|excessive}` (loss between 7% and 10% is rejected as ambiguous); `{kind:"milestone", skill, months, ref}`; `{kind:"stage", theory: erikson|piaget, stage, ageYears, ageText}`; `{kind:"apgar", appearance, pulse, grimace, activity, respiration, total, band?, what?}`; `{kind:"edd", lmp, edd}` (Naegele's rule, answer must show the date as "December 21, 2026") and `{kind:"gestational-age", lmp, onDate, weeks, days}`. **Any question that gives a child's heart rate, respiratory rate or blood pressure must carry a `peds-vital` check, and any question about doubling or tripling the birth weight a `weight-milestone` check, or the test fails.**
- `{kind:"ecg", rhythm, ref}` (the keyed answer must name the rhythm shown) and `{kind:"ecg-action", rhythm, context, ref}` (e.g. asystole + pulseless → the answer must say epinephrine, not defibrillate). Every ECG strip in a question needs one.
Put ABG questions under Fluid and Electrolyte Imbalances (the test plan has no acid–base topic) with `secondaryTopicIds` including `reduction-risk-potential--laboratory-values`. Lab names the lookup knows include sodium, potassium, chloride, bicarbonate, calcium, magnesium, lactate, glucose, urea, creatinine, platelets, WBC, hemoglobin, ALT, AST, INR, HbA1c, bilirubin, albumin high-sensitivity troponin (state the assay's limit in the question) and lithium (0.6–1.2 mmol/L). Urea (write "urea (BUN)" before the pair), bilirubin and HbA1c % [mmol/mol] pairs are checked too. Add new unit pairs (e.g. kPa, µmol/L creatinine, calcium) to `UNIT_PAIRS` in `tests/check-data.js` rather than typing conversions unchecked.
**Answer patterns (checked by `tests/check-data.js`)**: students must not be able to score by guessing. For the whole bank (new files plus the older `data/questions.json`) and for every file with 10 or more multiple-choice questions, the right answer may sit in the same position (A, B, C, D) in at most 40% of the single-answer questions, and may be the longest option (a tie counts) in at most 40%. Every drop-down box is checked the same way (a tie does not count for length), and in select-all questions the right answers must not usually be the first options. **For the whole bank the right answer must also be the longest option in at least 20% of the multiple-choice questions and of the drop-down boxes (aim for about 30%): if it is almost never the longest, that is a tell too.** **When writing a bank: make wrong options as long and as detailed as the right one, then run `node tests/shuffle-options.js data/questions/<file>.json` to balance the positions** (it permutes options with their explanations and keeps every key correct; run it with no arguments to rebalance everything). Latest figures are printed by `node tests/check-data.js`.
**Immunization schedules, screening programme ages and doses, newborn screening panels, alcohol guidance and similar rules differ by province/territory and from US guidance: do not state specific ages or doses for them unless the question is marked `regional` with the difference written in the rationale.**
**needsReview has two kinds** (`reviewKind`):
- `"regional"`: the NCLEX model may differ from provincial/Canadian practice, or the question relies on US-only vs Canadian practice (e.g. controlled-substance rules, scope of practice, substitute decision-makers). She sees "NCLEX model: provincial rules may differ". **The detail must be in the `rationale`** (a test checks it mentions provincial/Canadian/US practice) and `reviewNote` says what to check.
- `"clinical"`: real doubt about the clinical answer. She sees "Waiting for a clinical check". Use it only for real doubt.
**Writing questions**: original (never copy the test plan or a commercial bank), entry-level RN scope, generic drug names, lab values with units, glucose in both mmol/L and mg/dL, temperatures in °C with °F, Canadian-friendly wording. At least 4 questions per topic covering different learning points, and at least 40% Next Gen types (matrix, dropdown, highlight, dragdrop, bowtie, trend). Every wrong option needs a reason. Set `needsReview: true` (with `reviewKind` and `reviewNote`) when not fully sure or when the answer depends on province/territory rules, and list the flagged questions to the user after each task. Prefer drugs that exist in both Canada and the US; give units in both systems.

## Case studies (`data/casestudies.json`)
`{ "caseStudies": [ {id "cs-…", title, client, age, group (Pediatric | Maternity | Adult | Older adult), setting, summary, tabs[5], questions[6]} ] }`. Today 12 cases (72 questions): heart failure (older adult), COPD exacerbation, DKA, stroke (older adult), acute kidney injury with hyperkalemia (older adult), severe preeclampsia (maternity), alcohol withdrawal (assessment and safety only), wound evisceration, sepsis, bronchiolitis (pediatric), upper GI bleed and a heparin infusion error. At least 2 cases must be pediatric, maternity or older adult.
- **Tabs**, always these 5 in this order, with these labels: `notes` (Nurses' notes), `vitals` (Vital signs), `labs` (Lab results), `orders` (Orders and medications), `history` (History and physical). The vitals tab has `columns` and `rows: [{id, from, cells}]` (a cell may use the compact pair form, e.g. column `Temp °C [°F]` with cell `38.1 [100.6]`); every other tab has `entries: [{id, from, title, text | columns + rows}]`. `from` (1 to 6) is the question at which the entry appears, so the exhibits grow as the case unfolds; entries are listed in the order they appear. Every question from 2 to 6 must add new information, and the notes, vitals and history tabs need an entry for question 1. Exhibit ids are unique and never reused.
- **Questions**: exactly 6, one per clinical judgment step in this order: recognize-cues, analyze-cues, prioritize-hypotheses, generate-solutions, take-action, evaluate-outcomes (usual types: highlight; matrix/dropdown; mcq/dropdown; sata; dragdrop/mcq; trend/matrix). They are ordinary questions (all question-bank fields, rationale, a reason for every wrong option, `needsReview`) plus `caseStudy: {id, step}`, `uses: [exhibit ids]` (only exhibits that have appeared by that question) and `scoring`, a sentence stating the scoring method for the type (the exact texts are in `SCORING_TEXT` in `tests/check-data.js`). Every case needs at least 4 `checks` (lab, vital sign, ABG …) and a pediatric case needs `peds-vital` checks for heart rate and respiratory rate; numbers in the exhibits are checked against the tables too (unit pairs in tables, exhibits and questions).
- **In the app**: Practice > Cases lists the cases; a case plays its 6 questions one at a time with the exhibit tabs (a dot marks tabs with new information, new entries carry a "New" tag), **no going back**, and ends with the result: points per clinical judgment step, total, and every rationale. The result is saved in `S.cases[caseId]` (tries, last result with its 6 steps, best result); wrong answers go to My mistakes like any other question, and Progress shows accuracy at each of the 6 steps from the latest try of each case.
- Case questions count in the whole-bank answer-pattern checks (position, longest option). `tests/shuffle-options.js` also shuffles this file. The review sheet lists each case question with its exhibits and scoring.

## Content order and IDs
- Content can be **reordered, inserted or removed** safely.
- **Never change or reuse an existing ID**: progress is attached to it. To fix a typo in a name, change the text, not the `id`.
- New items need a new unique `id`; `tests/check-data.js` checks this.
- Never rename a badge `id` in `js/badges.js`.
- `LEGACY_V3` (positions → old ids) and `LEGACY_V5` (old ids → official ids) in `js/store.js` are frozen, used only to migrate old progress. Never edit them.
- Dates use the phone's local calendar day (`dayKey()`), not UTC.
