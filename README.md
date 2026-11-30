# NCLEX-RN Study Dashboard

**Live site:** https://showrav31.github.io/nclex-prep/

A mobile-first study app for the NCLEX-RN: the official Client Needs syllabus with self-ratings, a phased study plan, practice questions (including Next Gen item types), quick-reference tables and a Canada RN roadmap. Study tools: flashcards with spaced repetition, notes per topic, a log of mistakes with retry, a study timer with a weekly chart, and badges. Progress is saved locally in your browser, with backup and restore in More.

## Files
- `index.html`, `css/style.css`, `js/*.js`: the app
- `data/*.json`: syllabus, questions, study plan, Canada roadmap, quick reference, exam guide
- `data/questions/`: question banks per category (10 question types incl. calculations and ECG strips; a rationale for every option; dosage, ABG, lab and ECG answers re-checked by the tests)
- `source/nclex-2026-syllabus.json`: the official 2026 NCLEX-RN Test Plan syllabus data (source of truth; `data/syllabus.json` is an exact copy)
- `sw.js`, `manifest.json`, `icons/`, `js/offline.js`: the installable, offline-first app (run `node tests/stamp-sw.js` after any change to bump its versions)
- `tests/`: `node tests/check-data.js`, `node tests/browser-test.js`, `node tests/simulate-mock.js`, `node tests/test-adapt.js` (and `node tests/perf-load.js` to measure the first load)

## Hosting
Served by GitHub Pages from the `main` branch, root folder. No build step. All paths are relative because the site lives under `/nclex-prep/`.

To try it locally, serve the parent folder so the URL matches Pages (`python3 -m http.server` from the folder that contains `nclex-prep`, then open `http://localhost:8000/nclex-prep/`). Opening `index.html` directly from disk won't load the data files.

## Credits
Portions copyrighted by the National Council of State Boards of Nursing, Inc. All rights reserved.

Syllabus categories and exam weights are based on the 2026 NCLEX-RN Test Plan © National Council of State Boards of Nursing (NCSBN). Official test plan: https://www.nclex.com/test-plans.page. This project is an independent study aid and is not affiliated with or endorsed by NCSBN.
