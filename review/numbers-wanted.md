# Numbers wanted in lessons (not typed)

> **Sets 1 and 2 are done:** CPR (with a note on Canada), Apgar, pregnancy length, Naegele's rule, trimesters and term dates, GCS, pressure injury stages, lithium, Piaget and Erikson ages, infant weight, INR and aPTT targets and the Alberta immunization schedule are in `data/reference.json` (`keyNumbers`) and shown in the lessons. Everything else below is still wanted. The items waiting for verification are listed in `review/numbers-pending.md`.

The Quick lessons never contain a number that is not in `data/reference.json` (a test enforces it). Where a number would help, the lesson teaches the idea in words and the number is listed here. **To use one:** verify it from an official source (NCSBN, Canadian guidelines such as Heart & Stroke, Public Health Agency of Canada, your province or the hospital's policy), add it to `data/reference.json` (or ask for a `refTable`), and ask for the lesson to be updated.

Each entry: lesson id · the number · why it helps. "Regional" means it differs by province, territory, facility or country, so give the source with it.

## Management of Care (`les-management-of-care--…`)
- `informed-consent` · age of consent / "mature minor" rules by province · tells her who can consent for a young client. Regional.
- `confidentiality-information-security` · how long records must be kept · Regional.
- `advance-directives-self-determination-life-planning` · who may witness a directive and its form · Regional (not a number, but a rule that differs).

## Pharmacological and Parenteral Therapies (`les-pharmacological-parenteral--…`)
- `blood-and-blood-products` · how soon blood must be started after it leaves the blood bank; maximum hours for one unit; when to take vital signs in the first minutes and the rate to start slowly · exact timing is a safety rule. Regional (hospital policy).
- `medication-administration` · normal time window for "on time" doses (scheduled drug within a set number of minutes) · Regional (policy).
- `adverse-effects-contraindications-side-effects-interactions` · none needed.
- `expected-actions-outcomes` · pulse and breathing limits for holding digoxin, beta blockers and opioids · very commonly tested "hold the drug if" values. Regional (policy).
- `parenteral-intravenous-therapies` · how often to change IV tubing and dressings; how often to check an IV site · Regional (policy).
- `central-venous-access-devices` · how often to flush or change a central line dressing · Regional (policy).
- `total-parenteral-nutrition` · how long a TPN bag may hang; the blood glucose check schedule · Regional (policy).
- `pharmacological-pain-management` · how long after a drug to re-check pain (by route) · commonly tested.
- `dosage-calculations` · the conversion factors (for example kg to lb, mg to mcg) and drop factors, and the formula examples · already in the Practice drills, not typed in the lesson.

## Physiological Adaptation (`les-physiological-adaptation--…`)
- `medical-emergencies` · adult, child and infant chest compression rate, depth and ratio to breaths; time to check a pulse; AED pad use · the core CPR numbers. Regional (Heart & Stroke Canada guidelines and local protocol).
- `hemodynamics` · heart rate limits for bradycardia and tachycardia, and the rate at which ventricular tachycardia is called · helps read a strip.
- `fluid-and-electrolyte-imbalances` · sodium, potassium and calcium ranges and critical values; safe IV potassium rate and concentration · critical values differ by lab. Regional.
- `alterations-in-body-systems` · how often to suction, to turn and position, to check a chest tube, drains and a tracheostomy; incubation periods of common infections (for example chickenpox, measles, influenza); time before staples or stitches may be removed · each is a commonly tested number.
- `illness-management`, `pathophysiology`, `unexpected-response-to-therapies` · normal vital sign and lab limits for "report now" (see Vital signs and Labs below).

## Safety and Infection Control (`les-safety-infection-control--…`)
- `use-of-restraints-safety-devices` · how long a restraint order lasts by age group, how often to check the client and release the limbs, and how long a client may stay restrained · the exact rules differ by province and facility. Regional.
- `standard-precautions-transmission-based-precautions-surgical-asepsis` · hand washing time with soap and water and with alcohol rub; N95 fit-test; air changes per hour for a negative-pressure room; how long to stay in precautions for TB, chickenpox, measles, influenza · Regional (public health and policy).
- `emergency-response-plan` · none typed (RACE and PASS are letters). Number of drills per year · Regional.
- `accident-error-injury-prevention` · child car seat age, weight and height limits for rear-facing, forward-facing and booster seats · differs by province and territory. Regional.
- `ergonomic-principles` · safe lifting or transfer weight limits and when a mechanical lift is needed · Regional (workplace policy).
- `handling-hazardous-and-infectious-materials` · how full a sharps box may be; how long internal radiation implants stay in place, time limits for staff and visitors, safe distance · Regional (radiation safety policy).
- `home-safety` · hot water heater setting; smoke alarm testing schedule · Regional.
- `reporting-of-incident-event-irregular-occurrence-variance` · time limit for filing an incident report · Regional.
- `safe-use-of-equipment`, `security-plan` · none.

## Reduction of Risk Potential (`les-reduction-risk-potential--…`)
- `changes-abnormalities-in-vital-signs` · fever cut-off in °C; blood pressure limits; time to count an irregular pulse (now written "a minute"); oxygen level to act on; cuff size rule · very commonly tested.
- `diagnostic-tests` · fasting time before common tests; normal fetal heart rate range and nonstress test rules; how long to watch after a procedure · fetal heart rate range is a standard teaching value. Regional (facility).
- `laboratory-values` · critical values for potassium, sodium, glucose, calcium and others; platelet count at which bleeding becomes likely; INR and aPTT targets for each drug · critical limits differ by laboratory. Regional.
- `potential-for-alterations-in-body-systems` · how often to reposition a client (hours); urine output limit per hour · commonly tested.
- `potential-for-complications-of-diagnostic-tests-treatments-procedures` · how long to keep the leg straight after a groin puncture (cardiac catheterization); how long to watch after a procedure · Regional (facility).
- `potential-for-complications-from-surgical-procedures-and-health-alterations` · how soon after surgery to get out of bed; fever limit after surgery.
- `system-specific-assessments` · blood glucose limits for low and high; how to grade swelling (pitting scale); level of consciousness scores (Glasgow Coma Scale totals).
- `therapeutic-procedures` · fasting time before surgery; how often to monitor a client having moderate sedation (oxygen level, breathing, rhythm); recovery time before going home · Regional (facility).

## Basic Care and Comfort (`les-basic-care-comfort--…`)
- `nutrition-and-oral-hydration` · amounts for special diets (sodium limit, protein per day, calories, fluid limits, potassium) and a normal BMI range; how long a tube feed may hang; safe water flush volumes; urine output per hour that shows enough fluid. Only the idea of each diet is taught · amounts differ by diagnosis and facility. Regional (facility policy and Canadian dietary guidance).
- `mobility-immobility` · how often to reposition a client; how long traction weights may hang; pressure injury stages · commonly tested.
- `elimination` · normal urine output; how many days without a stool is constipation; bladder scan volume limits; irrigation volumes.
- `rest-and-sleep` · usual sleep hours by age · helps teaching. 
- `personal-hygiene` · safe bath water temperature; how long after death postmortem care may begin · Regional.
- `nonpharmacological-comfort-interventions` · how long heat or cold may stay on the skin; the pain rating scale range (0 to 10, and the scales for children) · commonly tested.
- `assistive-devices` · none.

## Psychosocial Integrity (`les-psychosocial-integrity--…`)
- `abuse-or-neglect` · how soon a suspected child abuse report must be made and to whom; the age at which adult-protection laws apply; screening questions for partner violence · differs by province and territory. Regional.
- `crisis-intervention` · how often to check a client on suicide precautions (observation intervals); time limits and checks for seclusion or restraint; how long a client may be held under mental health law · Regional (law and facility policy).
- `chemical-and-other-dependencies-substance-use-disorder` · when alcohol withdrawal starts and peaks (hours and days); how to score withdrawal (for example a withdrawal rating scale and its action levels); naloxone dose and repeat times · commonly tested; doses are for the reviewer to verify.
- `mental-health-concepts` · the safe blood level range for lithium and when to draw it; how long antidepressants take to work; how soon after a fall in mood to ask about safety · lithium range is already in the lab checks.
- `end-of-life-care` · how long after death before postmortem care or notification; how long signs of approaching death usually last · Regional (facility).
- `stress-management` · slow breathing counts and relaxation timing (for example breathe in and out counts) · helps teaching.
- `grief-and-loss` · usual length of grief, and when grief is called prolonged · deliberately not taught as a number, because it differs by culture.
- `behavioral-interventions`, `coping-mechanisms`, `cultural-awareness-cultural-influences-on-health`, `family-dynamics`, `religious-and-spiritual-influences-on-health`, `sensory-perceptual-alterations`, `support-systems`, `therapeutic-communication`, `therapeutic-environment` · none.

## Health Promotion and Maintenance (`les-health-promotion--…`)
- `aging-process` · ages that define each stage (newborn, infant, toddler, preschool, school-age, adolescent, adult, older adult); the routine well-child visit and vaccine schedule; when a baby should sleep in their own space; fall-risk screening interval · Regional (provincial schedules).
- `ante-intra-postpartum-and-newborn-care` · pregnancy length and the rule for the expected due date (first day of last period plus a set time), how many weeks make each trimester; normal fetal heart rate range and where to listen at each stage; how often prenatal visits happen; the stages and phases of labor with timing and dilation; APGAR: when it is scored and what the total means; normal fundus position by day after birth; blood loss that is too much after birth; newborn weight loss and feeding counts; wet diapers per day; newborn screening tests and when · Regional (newborn screening, routine newborn medicines and visit schedules differ by province).
- `developmental-stages-and-transitions` · ages for each Erikson and Piaget stage; ages for milestones (smile, sit, crawl, stand, walk, first words, sentences); ages at which to report delay; when the weight doubles and triples · commonly tested.
- `health-promotion-disease-prevention` · the vaccine schedule for children and adults (Canadian schedules differ by province and from US guidance); activity and sleep amounts; recommended alcohol limits · Regional.
- `health-screening` · ages and intervals for breast, cervical, colorectal and prostate screening and for blood pressure, cholesterol, diabetes and vision checks; blood pressure and lipid cut-offs · Regional (provincial programs differ).
- `lifestyle-choices` · how well each contraceptive method works; how long after a missed dose to use backup; how long emergency contraception can be used; menopause timing · Regional.
- `high-risk-behaviors`, `self-care`, `techniques-of-physical-assessment` · techniques-of-physical-assessment: normal ranges for children's vital signs by age and cuff size rule; the others none.

## Visuals (Learn > Visuals)
The pictures teach these in words only. Each entry: visual id · the number · why it helps.
- `vz-listen` · which intercostal space each heart valve area is in · the usual way the spots are named in exams.
- `vz-injections` · the needle angle for each route; the usual amounts and needle lengths for each muscle site · commonly tested. Regional (policy).
- `vz-lungs` · the usual wet suction level for a chest drain; the amount of drainage per hour that should be reported · exact report limits. Regional (policy).
- `vz-lines` · flush volumes and how often; dressing change interval · Regional (policy).
- `vz-birth` · the station scale (distance above or below the spines); how much the fundus drops each day; when it can no longer be felt · commonly tested.
- `vz-fluids` · the salt strength of each example fluid · the usual way IV fluids are named in questions.
- `vz-glucose` · the blood sugar values that mean low and high, and the amount of fast sugar to give · commonly tested. Regional (units differ).
- `vz-stroke` · the time window for clot-busting treatment · commonly tested. Regional (protocol).
- `vz-cycle` · the blood pressure ranges for normal and high · Regional (Canadian targets differ from US).
- `vz-isolation` · how close you must be to need a mask for droplet precautions; air changes for a negative pressure room · sometimes tested. Regional (policy).
- `vz-sterile` · how long to scrub and to use hand rub; the width of the unsterile border on a drape · commonly tested.
- `vz-cpr` · how long to check the pulse; how many back blows and thrusts in each turn · commonly tested. (Compression and ratio numbers already come from keyNumbers.)
- `vz-positions` · the head-of-bed angle for semi-Fowler's and high Fowler's · commonly tested.
- `vz-tubes` · the stomach acidity value that supports placement; usual balloon volume; trach cuff pressure · Regional (policy).
- `vz-meds` · how many half-lives to reach a steady level and to clear a drug · commonly tested.
- `vz-burns` · the percentage of body surface for each body part and the fluid formula · commonly tested. (Left out on purpose.)
