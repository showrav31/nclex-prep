# Numbers still waiting to be verified

Made from the `pendingVerification` lists in `source/key-numbers-set1.json` (revision 3) and `source/key-numbers-set2.json` (revision 2), with items that appear in both joined. **None of them is in the app as a number.** The lessons teach these points in words. When a number is verified, send it as a new set (same format) and it can be added under `keyNumbers` and shown in the lesson.

The 28 verified items of sets 1 and 2 are already in `data/reference.json` under `keyNumbers`. See `review/numbers-wanted.md` for the longer wish list by lesson.

## Waiting for your verification (`pendingVerification`)

### Changes in Vital Signs, Physical Assessment, Hemodynamics (`changes-abnormalities-in-vital-signs`, `techniques-of-physical-assessment`, `hemodynamics`)
- Pulse limits for bradycardia and tachycardia by age
- Fever cut-off
- Oxygen saturation action level
- Digoxin and beta-blocker hold parameters
- Plan: vital signs by age are already in `reference.json`; verify the rest next.

### Pregnancy, Birth and Newborn Care (`ante-intra-postpartum-and-newborn-care`)
- Labour stages
- Fetal heart rate range
- Postpartum fundus and bleeding limits
- Apgar colour, tone and reflex rows
- Plan: verify from SOGC and ACOG.

### Restraints (`use-of-restraints-safety-devices`)
- Order duration and check intervals
- Plan: US (CMS) and Canadian rules differ. Verify Alberta and Canada; otherwise keep "follow your facility's policy".

### Accident Prevention and Home Safety (`accident-error-injury-prevention`, `home-safety`)
- Car seat rules (Alberta)
- Water heater setting
- Smoke alarm testing
- Plan: Alberta law and Canadian guidance; regional.

### Blood, TPN, IV therapy and central lines (`blood-and-blood-products`, `total-parenteral-nutrition`, `parenteral-intravenous-therapies`, `central-venous-access-devices`)
- Transfusion timing
- TPN hang time and glucose checks
- IV tubing and dressing change intervals
- Line flushes
- Plan: mostly set by facility policy. Verify Canadian Blood Services and Alberta guidance for transfusion; teach the rest as "follow policy".

### Fluid and Electrolyte Imbalances (`fluid-and-electrolyte-imbalances`)
- IV potassium rate and concentration limits
- Plan: facility policy. Teach the safety rule (never IV push, use a pump, dilute) without typing rates.

## Teach in words only, "follow your facility's policy" (`teachInWordsOnly_followPolicy`, set 1)
- Tubing, dressing and line change intervals
- TPN bag hang time
- Sharps box fill level
- Fire and disaster drills per year
- Incident report deadline
- Visitor time limits for internal radiation
- Postmortem care timing
- Facility deadlines of the "ATT-like" kind (as written in the source file)
- Water heater and smoke alarm schedules (teach the idea)

## Already in the app, but still to confirm (from the developer notes in the source files)
- Preterm ("born before 37 weeks"): standard teaching, but not in the fetched source.
- Postterm ("42 weeks 0 days or later"): follows ACOG, while the linked Cedars-Sinai page says "after 42 weeks".
- CPR in Canada: the Canadian (asterisked) changes in the 2025 edition were not read, and the children's centimetre values come from older pages.
- Apgar 5-minute cut-off and the Glasgow Coma Scale severity bands: shown as "instructor to confirm".
