# Numbers still waiting to be verified

These come from `source/key-numbers-set1.json` (the `pendingVerification` and `teachInWordsOnly_followPolicy` lists). **None of them is in the app as a number.** The lessons still teach these points in words. When a number is verified, send it as a new set (same format as set 1) and it can be added under `keyNumbers` and shown in the lesson.

Set 1 (22 verified items) is already in `data/reference.json` under `keyNumbers`. See `review/numbers-wanted.md` for the longer wish list by lesson.

## Waiting for your verification (`pendingVerification`)

### Developmental Stages and Transitions (`developmental-stages-and-transitions`)
- Erikson stage ages (the lesson names the stages in words, with no ages)
- Developmental milestones by age (CDC checklists)
- When birth weight doubles and triples
- Plan from the source file: verify from CDC, AAP and the Canadian Paediatric Society.

### Pregnancy, Birth and Newborn Care (`ante-intra-postpartum-and-newborn-care`)
- Trimester week ranges
- Apgar rows for muscle tone, reflex response and colour (only heart rate and breathing are verified)
- Labour stages
- Fundal height and postpartum bleeding limits
- Plan from the source file: verify from ACOG and SOGC.

### Laboratory Values, Hemodynamics, Changes in Vital Signs (`laboratory-values`, `hemodynamics`, `changes-abnormalities-in-vital-signs`)
- aPTT target (one source says at least twice normal; usual teaching is 1.5 to 2.5 times control)
- Bradycardia and tachycardia cut-offs by age
- Fever cut-off
- Oxygen saturation action level
- Digoxin and beta-blocker hold parameters
- Plan from the source file: many are lab- or protocol-specific, so teach "use your lab's range and your facility's parameters", with any example number marked as an example only.

### Restraints (`use-of-restraints-safety-devices`)
- Order duration and check intervals
- US (CMS) and Canadian rules differ. Verify Alberta/Canada; otherwise keep "follow your facility's policy".

### Accident Prevention and Home Safety (`accident-error-injury-prevention`, `home-safety`)
- Car seat rules
- Water heater setting
- Smoke alarm testing
- Alberta law and Canadian guidance; regional.

### Blood, TPN, IV therapy and central lines (`blood-and-blood-products`, `total-parenteral-nutrition`, `parenteral-intravenous-therapies`, `central-venous-access-devices`)
- Transfusion timing
- TPN hang time and glucose checks
- IV tubing and dressing change intervals
- Line flushes
- Mostly facility policy. Verify Canadian Blood Services and Alberta guidance for transfusion; teach the rest as "follow policy".

### Fluid and Electrolyte Imbalances (`fluid-and-electrolyte-imbalances`)
- IV potassium rate and concentration limits
- Facility policy. The lesson teaches the safety rule (never IV push, use a pump, dilute) without typing rates.

## Teach in words only, "follow your facility's policy" (`teachInWordsOnly_followPolicy`)
- Tubing, dressing and line change intervals
- TPN bag hang time
- Sharps box fill level
- Fire and disaster drills per year
- Incident report deadline
- Visitor time limits for internal radiation
- Postmortem care timing
- Facility deadlines of the "ATT-like" kind (as written in the source file)
- Water heater and smoke alarm schedules (teach the idea)

## Other points to check when you verify (from the data review)
- Apgar heart rate: set 1 says "under 100 = 1, over 100 = 2", which does not say what 100 itself scores. Many sources put exactly 100 with the higher score.
- Piaget: set 1 says formal operations begin at about 12 years; `tests/reference-ranges.js` (used to check questions) allows 11. Both are approximate.
- Several set 1 notes are written for the developer (for example "Colour, muscle tone and reflex scoring rows were NOT checked yet; do not teach them until verified"). The app shows notes under the number as written, so reword them in the source if you want a student-friendly line.
