# Numbers still waiting to be verified

These come from the `pendingVerification` and `teachInWordsOnly_followPolicy` lists in `source/key-numbers-set1.json` (revision 2) and `source/key-numbers-set2.json`, with repeated entries joined. **None of them is in the app as a number.** The lessons teach these points in words. When a number is verified, send it as a new set (same format) and it can be added under `keyNumbers` and shown in the lesson.

The 28 verified items of sets 1 and 2 are already in `data/reference.json` under `keyNumbers`. See `review/numbers-wanted.md` for the longer wish list by lesson.

## Waiting for your verification (`pendingVerification`)

### Changes in Vital Signs, Physical Assessment, Hemodynamics, Laboratory Values (`changes-abnormalities-in-vital-signs`, `techniques-of-physical-assessment`, `hemodynamics`, `laboratory-values`)
- Bradycardia and tachycardia limits by age
- Fever cut-off
- Oxygen saturation action level
- Digoxin and beta-blocker hold parameters
- Plan from the source files: vital signs by age are already in `reference.json`; verify the rest next. Many are protocol-specific, so teach "use your lab's range and your facility's parameters".

### Pregnancy, Birth and Newborn Care (`ante-intra-postpartum-and-newborn-care`)
- Labour stages
- Fetal heart rate range
- Postpartum fundus and bleeding limits
- Apgar colour, muscle tone and reflex rows
- Plan from set 2: verify from SOGC and ACOG.

### Restraints (`use-of-restraints-safety-devices`)
- Order duration and check intervals
- Verify Alberta and Canadian rules (US CMS rules differ); otherwise keep "follow your facility's policy".

### Accident Prevention and Home Safety (`accident-error-injury-prevention`, `home-safety`)
- Car seat rules (Alberta)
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

## Other points to check (from the source files' developer notes and the data review)
- aPTT target: set 2 now gives it (in the app). Revision 2 of set 1 still lists it as pending, so remove it there next time.
- Developmental milestones by age (CDC checklists): on the first version of the list, not on either list now.
- Preterm ("before 37 weeks"): not in the set 2 source text; confirm before it is added as a key number.
- Postterm: set 2 says "after 42 weeks" and late term ends at 41 weeks 6 days, so 42 weeks 0 days has no name. ACOG counts 42 weeks 0 days and beyond as postterm.
- CPR in Canada: the Canadian (asterisked) changes in the 2025 edition were not read, and the children's centimetre values come from older pages.
- Apgar 5-minute cut-off and the Glasgow Coma Scale severity bands: shown as "instructor to confirm".
