# Visuals report (Learn > Visuals)

**Every visual is `needsReview` (clinical). Nothing here is instructor-signed-off.**

Files for the instructor:
- `review/visual-review.csv` (fill in `reviewer verdict` and `comments`), or `review/visual-review.md` to read;
- `review/numbers-wanted.md`, section "Visuals": numbers to verify before they can be shown.

Import the filled sheet with `node tests/import-review.js <file.csv>`.

## The 24 visuals

| Visual | Kind | What it teaches |
|---|---|---|
| The heart (`vz-heart`) | 3D | Chambers, valves, large vessels, blood flow, the electrical signal beside an ECG wave |
| Lungs, airway and chest drain (`vz-lungs`) | 3D | Airway, lobes, pleura, air or fluid squashing a lung, the drainage unit |
| Where to listen (`vz-listen`) | 3D | Stethoscope places for heart and lung sounds |
| Injection sites and angles (`vz-injections`) | 3D | Muscle and under-the-skin sites, needle path for each route |
| Central lines (`vz-lines`) | 3D | PICC, central catheter and port: route, tip, what to check |
| Pelvis, birth and fundus (`vz-birth`) | 3D | How far down the baby is, birth movements, the fundus after birth |
| Acid-base balance (`vz-acidbase`) | Diagram | The four disorders and compensation on a see-saw |
| Potassium, calcium, magnesium (`vz-electrolytes`) | Diagram | Effects of high and low levels, with ECG strips where the app has one |
| Body fluids and IV fluids (`vz-fluids`) | Animation | Fluid spaces; isotonic, hypotonic and hypertonic fluids |
| Kidney and pressure hormones (`vz-kidney`) | Diagram | One nephron, then the pressure hormone chain |
| Blood sugar and insulin (`vz-glucose`) | Diagram | Too low and too high: signs and actions |
| Stroke: areas and signs (`vz-stroke`) | Diagram | Brain supply areas, signs, the quick check |
| Pressure injury stages (`vz-pressure`) | Diagram | Skin cross-section for each stage; wording read from `keyNumbers` |
| Heartbeat and blood pressure (`vz-cycle`) | Animation | Fill and squeeze, valves, the two pressure numbers |
| Isolation gear (`vz-isolation`) | Animation | Order on and off ("tap the next item"), airborne, droplet, contact |
| Clean hands, sterile field (`vz-sterile`) | Diagram | Hand surfaces, what breaks sterility, two put-in-order exercises |
| CPR, AED and choking (`vz-cpr`) | Diagram | Hand places by age, AED pads, choking; numbers from `keyNumbers` |
| Positions and safe lifting (`vz-positions`) | Diagram | Nine positions, when each helps, body mechanics |
| The abdomen (`vz-abdomen`) | Diagram | Quadrants, nine regions, order of examination |
| Tubes and ostomies (`vz-tubes`) | Diagram | Stomach tube, urinary catheter, tracheostomy, stoma sites |
| Growth and thinking maps (`vz-maps`) | Diagram | Erikson, Piaget (ages from `keyNumbers`), Maslow, clinical judgment loop |
| Medicine in the body (`vz-meds`) | Animation | Absorb, spread, break down, remove; peak, trough, half-life; build-up |
| Burns and wound healing (`vz-burns`) | Diagram | Burn depths in the skin, healing stages |
| Calm words ladder (`vz-talk`) | Diagram | What to say and avoid; safety steps |

## Please check these first
- **Infant CPR** is shown with two thumbs round the chest (or one heel), not two fingers. This follows my understanding of the 2025 heart association guidance. Older books and courses show two fingers.
- **Severe choking** says "back blows and abdominal thrusts, as you are trained". Older guidance gave abdominal thrusts only for adults.
- **Gear removal order** is the US (CDC) order used by the exam. Some Canadian provinces remove the gown before eye protection (the step says so).
- **CPR numbers** shown are the US values in `keyNumbers`, with the Canadian entry under them. The Canadian 2025 changes have not been checked.
- **Dorsogluteal** injection site is shown as "usually avoided".
- **Electrolyte ECG strips:** high potassium uses the ventricular fibrillation strip, low potassium and low magnesium use early ventricular beats, high magnesium uses slow sinus rhythm, calcium has none. The app has no strips for peaked T waves or long QT.

## What was left out, and why
- All numbers that are not already verified in the app (see `numbers-wanted.md`).
- Burn percentages (rule of nines) and fluid formulas: the task said words only.
- Head-down (Trendelenburg) position: routine use is not well supported, so it is not taught as a choice.
- Nothing in the list of 24 was skipped completely.

## What looks simple or not fully realistic
- All pictures are original shapes drawn by code. Bodies, hands, organs and the baby are simplified and not to scale.
- The child in CPR is a smaller figure with a bigger head; the choking figures are very schematic.
- The abdomen organ places, the stroke supply areas, the nephron, the tracheostomy and the see-saw are schematics, not anatomy drawings.
- "See it" under a wrong answer matches by topic, not by the exact question. A broad topic such as Medical Emergencies can offer a picture that is not about that question (for example stroke under a diabetes question).
- The 3D models are smooth simple solids. The heart and lungs are teaching shapes, not real anatomy.

## Decisions made without asking
- The visuals are saved for offline use in their own cache, after all data, so the app install is not heavier.
- A topic page, a lesson or a wrong answer loads the small visual screen code and word file to draw "See it". The drawings load only when opened.
- "See it" under a wrong answer shows at most two buttons. It also appears in case studies, like "Read the lesson". Never in mock exams.
- The Home card "Try a visual" loads nothing until she taps it.
- "Put in order" is tap-in-order, the same way as the app's ordering questions. It is not saved.
- "Quiz me" keeps its order for isolation gear, so "what comes next" makes sense.
- Flat figures (not 3D) were used for positions.
- Words like "all but one side" are used where a count would be needed.
- The content tests now also read the `js/viz` folder (for developer-note leaks).
- Browser tests for the visuals were added from phase 1, not only in phase 4. My own tap helper there was fixed so it waits for scrolling and does not tap the very edge of a thin line; no check was weakened.
- The performance check is about what is downloaded (only the word file joins the first download), not a fixed byte limit that later content would break.
- The computer running this work was replaced during phase 2. Unsaved phase 2 drafts were lost and rebuilt from the notes of the session.
- Deleting the merged branches was refused by GitHub, so they are still there.

## Numbers wanted
Listed in `review/numbers-wanted.md` under "Visuals": valve listening spaces, needle angles and amounts, chest drain limits, line flush and dressing times, fetal station and fundus scale, IV salt strengths, blood sugar limits and fast sugar amount, stroke treatment window, blood pressure ranges, droplet distance, scrub time and drape border, pulse check time and choking counts, head-of-bed angles, tube checks (acidity, balloon, cuff), half-life counts, burn percentages and fluid formula.

## Sizes and speed
| What | Size |
|---|---|
| 3D engine (`js/viz/engine.js`) | 23 KB (limit 30) |
| Word file (`data/visuals.json`) | 153 KB, about 29 KB compressed |
| Biggest drawing (`js/viz/cpr.js`) | 8 KB (limit 40) |
| Visual screen code (`js/viz/screen.js`) | 21 KB |
| All visual code and styles (28 files) | 159 KB, 61 KB compressed |
| Total with the word file | about 312 KB, 90 KB compressed |

First load, simulated Slow 3G and a slow phone:

| | First screen | Over the wire | Critical files |
|---|---|---|---|
| Before the visuals | 5.1 s | 177 KB | 175 KB compressed |
| After | 5.4 s | 185 KB | 176 KB compressed |

So the first load is **very slightly heavier**: about 1 KB in the files needed for the first screen (the links, the Home card and the list screen), and about 0.3 s in the measured run. No drawing, engine or visual style loads before she asks for it. The full offline download grew by the word file (about 29 KB compressed); the drawings are saved after it (61 KB compressed).

## Versions
App `v37`, data `d29`, visuals `z6`. The saved-progress schema did not change (still 13).
