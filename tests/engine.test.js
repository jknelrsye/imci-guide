/**
 * Accuracy tests — every expected value is transcribed from the WHO IMCI
 * Chart Booklet (March 2014), referenced by page in the test name.
 *
 * Run: node --test tests/
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { classifySickChild, classifyYoungInfant, doses, FAST_BREATHING, weightPlausible, expectedWeightRange } from '../assets/engine.js';

const ids = (r) => r.classifications.map((c) => c.id);
const has = (r, id) => ids(r).includes(id);
const only = (r, ...expected) => {
  const got = ids(r).sort();
  assert.deepEqual(got, [...expected].sort(), `expected ${expected} got ${got}`);
};

const child = (over = {}) => ({
  ageMonths: 24,
  weightKg: 12,
  tempC: 37.0,
  danger: {},
  cough: { present: false },
  diarrhoea: { present: false },
  fever: { present: false },
  ear: { present: false },
  nutrition: { wfhZ: -1, muacMm: 135 },
  anaemia: { pallor: 'none' },
  hiv: { motherStatus: 'negative' },
  ...over,
});

/* ------------------------------------------------------------------ */
/* General danger signs — p.3                                          */
/* ------------------------------------------------------------------ */

test('p.3 any general danger sign → VERY SEVERE DISEASE (pink)', () => {
  const r = classifySickChild(child({ danger: { convulsions: true } }));
  assert.ok(has(r, 'very-severe-disease'));
  assert.equal(r.classifications.find((c) => c.id === 'very-severe-disease').color, 'pink');
  assert.equal(r.urgentReferral, true);
});

test('p.3 danger sign does not erase the pneumonia classification', () => {
  const r = classifySickChild(
    child({ danger: { lethargic: true }, cough: { present: true, days: 2, breaths: 55 } }),
  );
  assert.ok(has(r, 'very-severe-disease'));
  assert.ok(has(r, 'severe-pneumonia'));
});

/* ------------------------------------------------------------------ */
/* Cough / fast breathing thresholds — p.4                             */
/* ------------------------------------------------------------------ */

test('p.4 fast-breathing threshold is 50 below 12 months and 40 from 12 months', () => {
  assert.equal(FAST_BREATHING(2), 50);
  assert.equal(FAST_BREATHING(11), 50);
  assert.equal(FAST_BREATHING(12), 40);
  assert.equal(FAST_BREATHING(59), 40);
});

test('p.4 6-month-old, 46 breaths → COUGH OR COLD (below 50)', () => {
  const r = classifySickChild(child({ ageMonths: 6, weightKg: 7, cough: { present: true, days: 2, breaths: 46 } }));
  only(r, 'cough-cold', 'no-am', 'no-anaemia', 'hiv-unlikely');
});

test('p.4 6-month-old, 52 breaths → PNEUMONIA', () => {
  const r = classifySickChild(child({ ageMonths: 6, weightKg: 7, cough: { present: true, days: 2, breaths: 52 } }));
  assert.ok(has(r, 'pneumonia'));
  assert.equal(r.classifications.find((c) => c.id === 'pneumonia').color, 'yellow');
});

test('p.4 14-month-old, 42 breaths → PNEUMONIA (threshold 40)', () => {
  const r = classifySickChild(child({ ageMonths: 14, cough: { present: true, days: 2, breaths: 42 } }));
  assert.ok(has(r, 'pneumonia'));
});

test('p.4 stridor → SEVERE PNEUMONIA OR VERY SEVERE DISEASE', () => {
  const r = classifySickChild(child({ ageMonths: 4, cough: { present: true, days: 1, breaths: 40, stridor: true } }));
  assert.ok(has(r, 'severe-pneumonia'));
});

test('p.4 chest indrawing alone → PNEUMONIA (not severe)', () => {
  const r = classifySickChild(child({ ageMonths: 24, cough: { present: true, days: 2, breaths: 30, chestIndrawing: true } }));
  assert.ok(has(r, 'pneumonia'));
  assert.ok(!has(r, 'severe-pneumonia'));
});

test('p.4 wheeze resolving after bronchodilator → COUGH OR COLD', () => {
  const r = classifySickChild(
    child({ ageMonths: 10, weightKg: 8, cough: { present: true, days: 2, breaths: 54, wheezing: true, wheezeAfterTrial: 'resolved' } }),
  );
  assert.ok(has(r, 'cough-cold'));
  assert.ok(!has(r, 'pneumonia'));
});

test('p.4 wheeze persisting after bronchodilator → PNEUMONIA', () => {
  const r = classifySickChild(
    child({ ageMonths: 10, weightKg: 8, cough: { present: true, days: 2, breaths: 54, wheezing: true, wheezeAfterTrial: 'persist' } }),
  );
  assert.ok(has(r, 'pneumonia'));
});

test('p.4 cough 14 days → refer for possible TB or asthma assessment', () => {
  const r = classifySickChild(child({ cough: { present: true, days: 15, breaths: 26 } }));
  const c = r.classifications.find((x) => x.id === 'cough-cold');
  assert.ok(c.actions.some((a) => /possible TB or asthma assessment/.test(a.text)));
});

/* ------------------------------------------------------------------ */
/* Diarrhoea — p.5                                                     */
/* ------------------------------------------------------------------ */

test('p.5 severe dehydration: 2 of lethargic / sunken eyes / not able to drink / very slow pinch', () => {
  const r = classifySickChild(
    child({ diarrhoea: { present: true, days: 2, condition: 'lethargic', sunkenEyes: true, drinking: 'notAble', skinPinch: 'verySlow' } }),
  );
  assert.ok(has(r, 'severe-dehydration'));
  assert.equal(r.classifications.find((c) => c.id === 'severe-dehydration').color, 'pink');
});

test('p.5 some dehydration: 2 of restless / sunken eyes / drinks eagerly / slow pinch', () => {
  const r = classifySickChild(
    child({ diarrhoea: { present: true, days: 2, condition: 'restless', sunkenEyes: true, drinking: 'eagerly', skinPinch: 'slow' } }),
  );
  assert.ok(has(r, 'some-dehydration'));
});

test('p.5 one sign only → NO DEHYDRATION', () => {
  const r = classifySickChild(
    child({ diarrhoea: { present: true, days: 1, condition: 'normal', sunkenEyes: true, drinking: 'normal', skinPinch: 'normal' } }),
  );
  assert.ok(has(r, 'no-dehydration'));
});

test('p.5 15 days of diarrhoea with no dehydration → PERSISTENT DIARRHOEA (yellow)', () => {
  const r = classifySickChild(child({ diarrhoea: { present: true, days: 15 } }));
  const c = r.classifications.find((x) => x.id === 'persistent-diarrhoea');
  assert.ok(c);
  assert.equal(c.color, 'yellow');
});

test('p.5 15 days with severe dehydration → PERSISTENT DIARRHOEA (pink, refer)', () => {
  const r = classifySickChild(
    child({ diarrhoea: { present: true, days: 15, condition: 'lethargic', sunkenEyes: true, drinking: 'notAble', skinPinch: 'verySlow' } }),
  );
  const c = r.classifications.find((x) => x.id === 'persistent-diarrhoea');
  assert.equal(c.color, 'pink');
});

test('p.5 blood in stool → DYSENTERY with ciprofloxacin', () => {
  const r = classifySickChild(child({ ageMonths: 30, diarrhoea: { present: true, days: 2, bloodInStool: true } }));
  const c = r.classifications.find((x) => x.id === 'dysentery');
  assert.ok(c);
  // The default vignette carries a weight, so the dose is calculated at 15 mg/kg.
  assert.match(c.actions.find((a) => a.id === 'cipro').dose.amount, /180 mg/);
  const noWeight = classifySickChild(child({ ageMonths: 30, weightKg: undefined, diarrhoea: { present: true, days: 2, bloodInStool: true } }));
  assert.match(noWeight.classifications.find((x) => x.id === 'dysentery').actions.find((a) => a.id === 'cipro').dose.tab250, /1 tablet/);
});

test('p.5 dehydration, persistent diarrhoea and dysentery co-exist', () => {
  const r = classifySickChild(
    child({ diarrhoea: { present: true, days: 16, bloodInStool: true, condition: 'restless', sunkenEyes: true, drinking: 'eagerly', skinPinch: 'slow' } }),
  );
  assert.ok(has(r, 'some-dehydration'));
  assert.ok(has(r, 'persistent-diarrhoea'));
  assert.ok(has(r, 'dysentery'));
});

/* ------------------------------------------------------------------ */
/* Fever — p.6                                                         */
/* ------------------------------------------------------------------ */

test('p.6 high malaria risk + positive test → MALARIA', () => {
  const r = classifySickChild(child({ fever: { present: true, days: 2, malariaRisk: 'high', test: 'positive' } }));
  const c = r.classifications.find((x) => x.id === 'malaria');
  assert.ok(c);
  assert.match(c.actions.find((a) => a.id === 'al').dose.al, /1 tablet/);
});

test('p.6 high malaria risk + negative test → FEVER: NO MALARIA', () => {
  const r = classifySickChild(child({ fever: { present: true, days: 2, malariaRisk: 'high', test: 'negative' } }));
  assert.ok(has(r, 'fever-no-malaria'));
  assert.ok(!has(r, 'malaria'));
});

test('p.6 no test available, high risk → classify as MALARIA', () => {
  const r = classifySickChild(child({ fever: { present: true, days: 3, malariaRisk: 'high', test: 'notDone' } }));
  assert.ok(has(r, 'malaria'));
});

test('p.6 low risk, no test, no obvious cause → classify as MALARIA', () => {
  const r = classifySickChild(child({ fever: { present: true, days: 3, malariaRisk: 'low', test: 'notDone', otherBacterialCause: false } }));
  assert.ok(has(r, 'malaria'));
});

test('p.6 low risk, no test, obvious bacterial cause → FEVER: NO MALARIA', () => {
  const r = classifySickChild(child({ fever: { present: true, days: 3, malariaRisk: 'low', test: 'notDone', otherBacterialCause: true } }));
  assert.ok(has(r, 'fever-no-malaria'));
});

test('p.6 no malaria risk area → FEVER (green)', () => {
  const r = classifySickChild(child({ fever: { present: true, days: 2, malariaRisk: 'none' } }));
  assert.ok(has(r, 'fever'));
  assert.equal(r.classifications.find((x) => x.id === 'fever').color, 'green');
});

test('p.6 fever + stiff neck → VERY SEVERE FEBRILE DISEASE', () => {
  const r = classifySickChild(child({ fever: { present: true, days: 2, malariaRisk: 'high', test: 'positive', stiffNeck: true } }));
  assert.ok(has(r, 'very-severe-febrile'));
  assert.equal(r.urgentReferral, true);
});

test('p.6 measles + corneal clouding → SEVERE COMPLICATED MEASLES', () => {
  const r = classifySickChild(child({ fever: { present: true, measlesNow: true, cornealClouding: true } }));
  assert.ok(has(r, 'complicated-measles'));
});

test('p.6 measles + pus draining eye → MEASLES WITH EYE OR MOUTH COMPLICATIONS', () => {
  const r = classifySickChild(child({ fever: { present: true, measlesNow: true, pusEye: true } }));
  assert.ok(has(r, 'measles-complications'));
});

test('p.6 uncomplicated measles → MEASLES with vitamin A', () => {
  const r = classifySickChild(child({ fever: { present: true, measlesNow: true } }));
  const c = r.classifications.find((x) => x.id === 'measles');
  assert.ok(c);
  assert.equal(c.actions.find((a) => a.id === 'vitA').dose.dose, '200 000 IU');
});

test('p.6 measles within the last 3 months still classifies', () => {
  const r = classifySickChild(child({ fever: { present: false, measlesWithin3mo: true } }));
  assert.ok(has(r, 'measles'));
});

/* ------------------------------------------------------------------ */
/* Ear — p.7                                                           */
/* ------------------------------------------------------------------ */

test('p.7 tender swelling behind the ear → MASTOIDITIS (pink)', () => {
  const r = classifySickChild(child({ ear: { present: true, tenderSwelling: true } }));
  assert.equal(r.classifications.find((x) => x.id === 'mastoiditis').color, 'pink');
});

test('p.7 discharge 10 days → ACUTE EAR INFECTION', () => {
  const r = classifySickChild(child({ ear: { present: true, discharge: true, dischargeDays: 10 } }));
  assert.ok(has(r, 'acute-ear'));
});

test('p.7 ear pain alone → ACUTE EAR INFECTION', () => {
  const r = classifySickChild(child({ ear: { present: true, pain: true } }));
  assert.ok(has(r, 'acute-ear'));
});

test('p.7 discharge 20 days → CHRONIC EAR INFECTION', () => {
  const r = classifySickChild(child({ ear: { present: true, discharge: true, dischargeDays: 20 } }));
  const c = r.classifications.find((x) => x.id === 'chronic-ear');
  assert.ok(c);
  assert.ok(c.actions.some((a) => /quinolone/.test(a.text)));
});

test('p.7 no pain, no discharge → NO EAR INFECTION', () => {
  const r = classifySickChild(child({ ear: { present: true } }));
  assert.ok(has(r, 'no-ear'));
});

/* ------------------------------------------------------------------ */
/* Malnutrition — p.8                                                  */
/* ------------------------------------------------------------------ */

test('p.8 oedema + danger sign → COMPLICATED SEVERE ACUTE MALNUTRITION', () => {
  const r = classifySickChild(child({ danger: { lethargic: true }, nutrition: { oedemaBothFeet: true, muacMm: 130 } }));
  assert.ok(has(r, 'complicated-sam'));
  assert.equal(r.urgentReferral, true);
});

test('p.8 MUAC 110, appetite passes, no complication → UNCOMPLICATED SAM + RUTF', () => {
  const r = classifySickChild(child({ ageMonths: 18, weightKg: 8, nutrition: { muacMm: 110, appetite: 'pass' } }));
  const c = r.classifications.find((x) => x.id === 'uncomplicated-sam');
  assert.ok(c);
  assert.equal(c.actions.find((a) => a.id === 'rutf').dose.packets, '3.0');
});

test('p.8 MUAC 118 → MODERATE ACUTE MALNUTRITION, follow-up 30 days', () => {
  const r = classifySickChild(child({ nutrition: { muacMm: 118 } }));
  assert.ok(has(r, 'moderate-am'));
  assert.equal(r.followUpDays, 30);
});

test('p.8 MUAC 130 → NO ACUTE MALNUTRITION', () => {
  const r = classifySickChild(child({ nutrition: { muacMm: 130 } }));
  assert.ok(has(r, 'no-am'));
});

test('p.8 WFH/L -3.2 with pneumonia + chest indrawing → COMPLICATED SAM', () => {
  const r = classifySickChild(
    child({ cough: { present: true, days: 2, breaths: 30, chestIndrawing: true }, nutrition: { wfhZ: -3.2, appetite: 'pass' } }),
  );
  assert.ok(has(r, 'complicated-sam'));
});

test('p.8 iron is withheld when the child is on RUTF', () => {
  const r = classifySickChild(child({ nutrition: { muacMm: 110, appetite: 'pass' }, anaemia: { pallor: 'some' } }));
  const anaemia = r.classifications.find((x) => x.id === 'anaemia');
  assert.ok(anaemia);
  assert.ok(!anaemia.actions.some((a) => a.id === 'iron'));
});

/* ------------------------------------------------------------------ */
/* Anaemia — p.9                                                       */
/* ------------------------------------------------------------------ */

test('p.9 severe palmar pallor → SEVERE ANAEMIA (pink, refer)', () => {
  const r = classifySickChild(child({ anaemia: { pallor: 'severe' } }));
  assert.equal(r.classifications.find((x) => x.id === 'severe-anaemia').color, 'pink');
});

test('p.9 some pallor → ANAEMIA + iron + mebendazole at 1 year or older', () => {
  const r = classifySickChild(child({ ageMonths: 14, anaemia: { pallor: 'some' } }));
  const c = r.classifications.find((x) => x.id === 'anaemia');
  assert.ok(c.actions.some((a) => a.id === 'iron'));
  assert.ok(c.actions.some((a) => a.id === 'meb'));
});

test('p.9 some pallor under 1 year → no mebendazole', () => {
  const r = classifySickChild(child({ ageMonths: 8, weightKg: 7, anaemia: { pallor: 'some' } }));
  const c = r.classifications.find((x) => x.id === 'anaemia');
  assert.ok(!c.actions.some((a) => a.id === 'meb'));
});

/* ------------------------------------------------------------------ */
/* HIV — p.10-11                                                       */
/* ------------------------------------------------------------------ */

test('p.10 positive virological test → CONFIRMED HIV INFECTION', () => {
  const r = classifySickChild(child({ hiv: { motherStatus: 'positive', childVirological: 'positive' } }));
  assert.ok(has(r, 'confirmed-hiv'));
});

test('p.10 mother positive, virological negative, still breastfeeding → HIV EXPOSED', () => {
  const r = classifySickChild(child({ hiv: { motherStatus: 'positive', childVirological: 'negative', breastfeedingNow: true } }));
  assert.ok(has(r, 'hiv-exposed'));
});

test('p.10 mother positive, child not yet tested → HIV EXPOSED', () => {
  const r = classifySickChild(child({ hiv: { motherStatus: 'positive' } }));
  assert.ok(has(r, 'hiv-exposed'));
});

test('p.10 negative test in mother → HIV INFECTION UNLIKELY', () => {
  const r = classifySickChild(child({ hiv: { motherStatus: 'negative' } }));
  assert.ok(has(r, 'hiv-unlikely'));
});

/* ------------------------------------------------------------------ */
/* Composite & follow-up                                               */
/* ------------------------------------------------------------------ */

test('p.19 follow-up uses the earliest interval among classifications', () => {
  const r = classifySickChild(
    child({
      ageMonths: 20,
      cough: { present: true, days: 2, breaths: 45 },
      diarrhoea: { present: true, days: 2, condition: 'restless', sunkenEyes: true, drinking: 'eagerly', skinPinch: 'slow' },
      anaemia: { pallor: 'some' },
    }),
  );
  assert.equal(r.followUpDays, 3); // pneumonia 3 d < some dehydration 5 d < anaemia 14 d
});

test('all-green sick child is not an urgent referral', () => {
  const r = classifySickChild(child({ ageMonths: 30, cough: { present: true, days: 1, breaths: 28 } }));
  assert.equal(r.urgentReferral, false);
});

/* ------------------------------------------------------------------ */
/* Young infant — p.22-26                                              */
/* ------------------------------------------------------------------ */

const infant = (over = {}) => ({
  ageMonths: 1,
  ageDays: 21,
  weightKg: 3.2,
  tempC: 36.8,
  severe: {},
  jaundice: { present: false },
  diarrhoea: { present: false },
  feeding: { notAttached: false, notSuckling: false, feedsPerDay: 10 },
  hiv: { motherStatus: 'negative' },
  ...over,
});

test('p.22 60 breaths or more in a young infant → VERY SEVERE DISEASE', () => {
  const r = classifyYoungInfant(infant({ severe: { breaths: 62 } }));
  assert.equal(r.classifications.find((c) => c.id === 'very-severe-disease-infant').color, 'pink');
});

test('p.22 59 breaths is not fast breathing for a young infant', () => {
  const r = classifyYoungInfant(infant({ severe: { breaths: 59 } }));
  assert.ok(!has(r, 'very-severe-disease-infant'));
});

test('p.22 fever 37.5 °C or above → VERY SEVERE DISEASE', () => {
  assert.ok(has(classifyYoungInfant(infant({ tempC: 37.5 })), 'very-severe-disease-infant'));
});

test('p.22 temperature below 35.5 °C → VERY SEVERE DISEASE', () => {
  assert.ok(has(classifyYoungInfant(infant({ tempC: 35.2 })), 'very-severe-disease-infant'));
});

test('p.22 IM ampicillin and gentamicin dose by weight and age', () => {
  const r = classifyYoungInfant(infant({ weightKg: 3.2, ageDays: 21, severe: { notFeedingWell: true } }));
  const d = r.classifications.find((c) => c.id === 'very-severe-disease-infant').actions.find((a) => a.id === 'im-abx').dose;
  assert.equal(d.amp, '1.0 ml');
  assert.equal(d.gent, '2.4 ml'); // 3-<3.5 kg, 7.5 mg/kg at ≥7 days
});

test('p.22 under 7 days uses 5 mg/kg gentamicin', () => {
  const d = doses.imAmpGentInfant(3.2, 3);
  assert.equal(d.gent, '1.6 ml');
});

test('p.22 umbilical redness or pustules → LOCAL BACTERIAL INFECTION', () => {
  const r = classifyYoungInfant(infant({ severe: { umbilicusRedPus: true } }));
  assert.ok(has(r, 'local-bacterial-infection'));
  const d = r.classifications.find((c) => c.id === 'local-bacterial-infection').actions.find((a) => a.id === 'amox').dose;
  assert.equal(d.syrup, '5 ml (125 mg/5 ml)');
});

test('p.22 no severe signs → SEVERE DISEASE OR LOCAL INFECTION UNLIKELY', () => {
  assert.ok(has(classifyYoungInfant(infant()), 'severe-disease-unlikely'));
});

test('p.23 jaundice under 24 hours → SEVERE JAUNDICE', () => {
  const r = classifyYoungInfant(infant({ jaundice: { present: true, onsetUnder24h: true } }));
  assert.equal(r.classifications.find((c) => c.id === 'severe-jaundice').color, 'pink');
});

test('p.23 yellow palms or soles → SEVERE JAUNDICE', () => {
  const r = classifyYoungInfant(infant({ jaundice: { present: true, palmsSolesYellow: true } }));
  assert.ok(has(r, 'severe-jaundice'));
});

test('p.23 jaundice after 24 h, palms not yellow → JAUNDICE, follow-up 1 day', () => {
  const r = classifyYoungInfant(infant({ jaundice: { present: true } }));
  assert.ok(has(r, 'jaundice'));
  assert.equal(r.followUpDays, 1);
});

test('p.23 no jaundice → NO JAUNDICE', () => {
  assert.ok(has(classifyYoungInfant(infant({ jaundice: { present: false } })), 'no-jaundice'));
});

test('p.24 infant dehydration uses the same two-sign rule', () => {
  const r = classifyYoungInfant(
    infant({ diarrhoea: { present: true, condition: 'lethargic', sunkenEyes: true, skinPinch: 'verySlow' } }),
  );
  assert.ok(has(r, 'severe-dehydration'));
});

test('p.25 fewer than 8 breastfeeds in 24 h → FEEDING PROBLEM', () => {
  const r = classifyYoungInfant(infant({ feeding: { feedsPerDay: 5 } }));
  assert.ok(has(r, 'feeding-problem'));
});

test('p.25 thrush → FEEDING PROBLEM with home treatment', () => {
  const r = classifyYoungInfant(infant({ feeding: { feedsPerDay: 9, thrush: true } }));
  const c = r.classifications.find((x) => x.id === 'feeding-problem');
  assert.ok(c.actions.some((a) => a.id === 'thrush'));
});

test('p.25 feeding well → NO FEEDING PROBLEM', () => {
  assert.ok(has(classifyYoungInfant(infant({ feeding: { feedsPerDay: 10 } })), 'no-feeding-problem'));
});

/* ------------------------------------------------------------------ */
/* Dose table spot checks — p.12-19, 27                                 */
/* ------------------------------------------------------------------ */

test('p.12 amoxicillin syrup by age band', () => {
  assert.equal(doses.amoxicillinChild(2).syrup, '5 ml');
  assert.equal(doses.amoxicillinChild(11).syrup, '5 ml');
  assert.equal(doses.amoxicillinChild(12).syrup, '10 ml');
  assert.equal(doses.amoxicillinChild(36).syrup, '15 ml');
});

test('p.13 paracetamol for a 4-year-old', () => {
  const d = doses.paracetamolChild(48);
  assert.equal(d.tab100, '1 1/2 tablets');
  assert.equal(d.tab500, '1/2 tablet');
});

test('p.16 vitamin A by age', () => {
  assert.equal(doses.vitaminA(8).dose, '100 000 IU');
  assert.equal(doses.vitaminA(12).dose, '200 000 IU');
});

test('p.20 zinc dose by age', () => {
  assert.match(doses.zinc(3).dose, /1\/2 tablet/);
  assert.match(doses.zinc(8).dose, /1 tablet/);
});

test('p.19 Plan B ORS volume by weight', () => {
  assert.equal(doses.planB_ors(5), '200 – 450 ml');
  assert.equal(doses.planB_ors(8), '450 – 800 ml');
  assert.equal(doses.planB_ors(11), '800 – 960 ml');
  assert.equal(doses.planB_ors(15), '960 – 1600 ml');
});

test('p.21 RUTF packets by weight', () => {
  assert.equal(doses.rutf(8).packets, '3.0');
  assert.equal(doses.rutf(11).packets, '4.5');
});

test('p.17 diazepam by age band', () => {
  assert.equal(doses.diazepam(3).volume, '0.5 ml');
  assert.equal(doses.diazepam(20).volume, '1.5 ml');
  assert.equal(doses.diazepam(48).volume, '2.0 ml');
});

test('p.17 rectal artesunate pre-referral', () => {
  assert.equal(doses.artesunateSupp(3), '1 × 50 mg suppository');
  assert.equal(doses.artesunateSupp(8), '2 × 50 mg suppositories');
});

test('p.12 ciprofloxacin for dysentery', () => {
  assert.equal(doses.ciprofloxacin(3).tab250, '1/2 tablet');
  assert.equal(doses.ciprofloxacin(24).tab250, '1 tablet');
});

test('p.13 artemether-lumefantrine by weight', () => {
  assert.match(doses.artemetherLumefantrine(8), /1 tablet/);
  assert.match(doses.artemetherLumefantrine(16), /2 tablets/);
});

test('p.12 cotrimoxazole prophylaxis', () => {
  assert.equal(doses.cotrimoxazole(3).paedTab, '1 tablet (20/100 mg)');
  assert.equal(doses.cotrimoxazole(24).adultTab, '1/2 tablet (80/400 mg)');
});

/* ------------------------------------------------------------------ */
/* Regression guards                                                   */
/* ------------------------------------------------------------------ */

test('no nutrition measurement → no malnutrition classification is invented', () => {
  const r = classifySickChild(child({ nutrition: {} }));
  assert.equal(ids(r).some((id) => id.startsWith('no-am') || id.includes('malnutrition')), false);
});

test('cough-cold follow-up is 5 days', () => {
  const r = classifySickChild(child({ cough: { present: true, days: 2, breaths: 25 } }));
  assert.equal(r.followUpDays, 5);
});

test('young infant with no jaundice records NO JAUNDICE', () => {
  const r = classifyYoungInfant(infant());
  assert.ok(has(r, 'no-jaundice'));
});

test('a child with only a danger sign is referred, with no invented disease label', () => {
  const r = classifySickChild(child({ danger: { vomitsEverything: true } }));
  assert.ok(has(r, 'very-severe-disease'));
  assert.equal(r.urgentReferral, true);
  assert.equal(has(r, 'pneumonia'), false);
});

test('SpO2 below 90% adds an urgent referral even without fast breathing', () => {
  const r = classifySickChild(child({ cough: { present: true, days: 2, breaths: 30, spo2: 88 } }));
  assert.ok(has(r, 'hypoxaemia'));
  assert.equal(r.urgentReferral, true);
});

test('p.10 positive serology under 18 months without a virological test → HIV EXPOSED', () => {
  const r = classifySickChild(child({ ageMonths: 12, weightKg: 8, hiv: { motherStatus: 'positive', childSerological: 'positive' } }));
  assert.ok(has(r, 'hiv-exposed'));
});

test('p.25 a young infant who is not breastfed gets feeding counselling', () => {
  const r = classifyYoungInfant(infant({ feeding: { breastfed: false, feedsPerDay: 0 } }));
  const c = r.classifications.find((x) => x.id === 'feeding-problem');
  assert.ok(c.actions.some((a) => a.id === 'relactation'));
});

test('p.4 chest indrawing in an HIV-exposed child adds first-dose amoxicillin and referral', () => {
  const r = classifySickChild(
    child({
      ageMonths: 10, weightKg: 8,
      cough: { present: true, days: 2, breaths: 30, chestIndrawing: true },
      hiv: { motherStatus: 'positive' },
    }),
  );
  const p = r.classifications.find((c) => c.id === 'pneumonia');
  assert.ok(p.actions.some((a) => a.id === 'refer-hiv'));
  assert.equal(r.urgentReferral, true);
});

test('p.12 amoxicillin follows weight when a weight is known', () => {
  // Wasted 18-month-old at 8 kg sits in the 4–<10 kg band, not the age band.
  const d = doses.amoxicillinChild(18, 8);
  assert.equal(d.syrup, '5 ml');
  assert.equal(d.basis, 'weight');
  assert.equal(d.amount, '250 mg per dose');
  assert.equal(doses.amoxicillinChild(18).basis, 'age');
});

test('p.13 a 2-month-old is never handed a tablet for paracetamol', () => {
  const d = doses.paracetamolChild(2, 4.5);
  assert.match(d.form, /Syrup/);
  assert.equal(d.tab100, undefined);
  assert.equal(d.tab500, undefined);
  // 15 mg/kg of 4.5 kg rounded to the nearest 5 mg, as syrup 120 mg/5 ml.
  assert.equal(d.amount, '70 mg (15 mg/kg)');
  assert.equal(d.dose, '2.9 ml');
  assert.match(d.freq, /Every 6 hours/);
});

test('p.13 paracetamol stays within 10–20 mg/kg across the weight range', () => {
  for (let kg = 3; kg <= 10; kg += 0.5) {
    const d = doses.paracetamolChild(6, kg);
    const mg = Number(d.amount.split(' ')[0]);
    const perKg = mg / kg;
    assert.ok(perKg >= 10 && perKg <= 20, `${kg} kg → ${perKg} mg/kg`);
  }
});

test('p.13 from 12 months the chart tablet row is the fallback when no weight is known', () => {
  const d = doses.paracetamolChild(18);
  assert.equal(d.tab100, '1 tablet');
  assert.equal(d.tab500, '1/4 tablet');
  assert.equal(d.amount, '100 mg per dose');
});

test('p.13 a weighed child over 12 months is dosed at 15 mg/kg, not the chart\'s fixed tablet', () => {
  // 14 kg: the chart's fixed 100 mg would be 7.1 mg/kg — half a dose.
  const d = doses.paracetamolChild(30, 14);
  assert.equal(d.amount, '210 mg (15 mg/kg)');
  assert.equal(d.tabs, '2 tablets of 100 mg');
  assert.match(d.note, /7\.1 mg\/kg/);
  const big = doses.paracetamolChild(48, 19);
  assert.equal(big.amount, '285 mg (15 mg/kg)');
});

test('p.14 vitamin A is not quoted from the 6-month table for a younger infant', () => {
  const r = classifySickChild(child({ ageMonths: 4, weightKg: 5.5, fever: { present: true, measlesNow: true } }));
  const c = r.classifications.find((x) => x.id === 'measles');
  const d = c.actions.find((a) => a.id === 'vitA').dose;
  assert.equal(d.dose, undefined);
  assert.match(d.note, /Under 6 months/);
});

test('p.12 the amoxicillin block flags a fixed dose that is high for the weight', () => {
  const d = doses.amoxicillinChild(2, 4.5);
  assert.equal(d.perKg, '56 mg/kg/dose');
  assert.match(d.note, /40 mg\/kg\/dose/);
  // 4.5 kg x 40 mg/kg/dose = 180 mg = 3.6 ml of the 250 mg/5 ml syrup.
  assert.match(d.note, /3\.6 ml \(180 mg\) twice daily/);
  assert.match(d.syrup, /^5 ml/);
});

test('p.12 a weight that contradicts the age band is called out, not silently dosed', () => {
  // 6-month-old recorded at 13.2 kg falls in the 12 months–3 years row.
  const d = doses.amoxicillinChild(6, 13.2);
  assert.equal(d.rowAge, '12 months up to 3 years');
  assert.equal(d.childAge, '2 months up to 12 months');
  assert.match(d.warning, /weight puts this child in the 12 months/i);
  assert.match(d.warning, /Confirm the weight/i);
});

test('p.12 the child age and the dose band agree when the weight fits', () => {
  const d = doses.amoxicillinChild(6, 7.5);
  assert.equal(d.warning, undefined);
  assert.equal(d.rowAge, '2 months up to 12 months');
});

test('weight plausibility rejects an impossible weight for the age', () => {
  assert.equal(weightPlausible(6, 13.2), false);
  assert.equal(weightPlausible(6, 7.5), true);
  assert.equal(weightPlausible(24, 12), true);
  assert.deepEqual(expectedWeightRange(6), [4.7, 11.9]);
});

test('p.12 ciprofloxacin warns about the tablet form for infants', () => {
  assert.match(doses.ciprofloxacin(2).note, /suspension/);
});

test('p.29 an HIV-exposed infant gets a nevirapine dose, not a generic line', () => {
  const r = classifyYoungInfant(infant({ weightKg: 3.4, ageDays: 21, hiv: { motherStatus: 'positive' } }));
  const c = r.classifications.find((x) => x.id === 'hiv-exposed');
  const d = c.actions.find((a) => a.id === 'arv').dose;
  assert.match(d.dose, /15 mg/);
  assert.match(d.drug, /Nevirapine/);
});

test('p.17 diazepam states its strength and route', () => {
  const d = doses.diazepam(3);
  assert.match(d.strength, /5 mg\/ml/);
  assert.match(d.strength, /per rectum/);
});

test('p.13 paracetamol caps the frequency at four doses a day', () => {
  assert.match(doses.paracetamolChild(18, 11).freq, /4 doses in 24 hours/);
  assert.match(doses.paracetamolChild(2, 4.5).freq, /4 doses in 24 hours/);
});

test('p.13 artemether-lumefantrine refuses to guess below 5 kg', () => {
  assert.match(doses.artemetherLumefantrine(4.2), /Below 5 kg/);
  assert.match(doses.artemetherLumefantrine(6), /1 tablet/);
});

test('p.5 persistent diarrhoea restores the extra vitamin A dose', () => {
  const r = classifySickChild(child({ diarrhoea: { present: true, days: 16 } }));
  const c = r.classifications.find((x) => x.id === 'persistent-diarrhoea');
  assert.ok(c.actions.some((a) => a.id === 'vitA2'));
  assert.ok(c.actions.some((a) => a.id === 'mm'));
});

test('p.9 NO ANAEMIA carries no treatment, as in the chart', () => {
  const r = classifySickChild(child({ anaemia: { pallor: 'none' } }));
  const c = r.classifications.find((x) => x.id === 'no-anaemia');
  assert.equal(c.actions.length, 0);
});

test('p.25 the keep-warm advice appears only for a low-weight infant', () => {
  const withLow = classifyYoungInfant(infant({ feeding: { feedsPerDay: 9, lowWeight: true } }));
  const without = classifyYoungInfant(infant({ feeding: { feedsPerDay: 5 } }));
  const a = withLow.classifications.find((x) => x.id === 'feeding-problem');
  const b = without.classifications.find((x) => x.id === 'feeding-problem');
  assert.ok(a.actions.some((x) => x.id === 'warm'));
  assert.ok(!b.actions.some((x) => x.id === 'warm'));
});

test('p.6 a referred child gets one clinic dose of paracetamol, not a home course', () => {
  const r = classifySickChild(child({ fever: { present: true, malariaRisk: 'high', test: 'positive', stiffNeck: true } }));
  const c = r.classifications.find((x) => x.id === 'very-severe-febrile');
  const p = c.actions.find((a) => a.id === 'para-clinic');
  assert.ok(p);
  assert.ok(!/every 6 hours/.test(p.text));
});

/* ------------------------------------------------------------------ */
/* Prescriber-safety regressions                                        */
/* ------------------------------------------------------------------ */

test('p.17 infant gentamicin states the 10 mg/ml paediatric strength, not 40', () => {
  const d = doses.imAmpGentInfant(3.2, 21);
  assert.match(d.note, /10 mg\/ml/);
  assert.match(d.note, /fourfold/);
  // 2.4 ml at 10 mg/ml is 24 mg = 7.5 mg/kg; at 40 mg/ml it would be 30 mg/kg
  assert.equal(Math.round((parseFloat(d.gent) * 10) / 3.2), 8);
});

test('p.17 child gentamicin states the 40 mg/ml adult strength', () => {
  assert.match(doses.imAmpGentChild(15).note, /40 mg\/ml/);
});

test('p.6 artesunate is withheld when malaria risk is low and the test is negative', () => {
  const r = classifySickChild(child({ ageMonths: 9, weightKg: 8, fever: { present: true, malariaRisk: 'low', test: 'negative', stiffNeck: true } }));
  const c = r.classifications.find((x) => x.id === 'very-severe-febrile');
  assert.ok(!c.actions.some((a) => a.id === 'artesunate'));
  assert.ok(c.actions.some((a) => a.id === 'abx'));
});

test('p.6 artesunate is given when the test is positive', () => {
  const r = classifySickChild(child({ ageMonths: 9, weightKg: 8, fever: { present: true, malariaRisk: 'high', test: 'positive', stiffNeck: true } }));
  assert.ok(r.classifications.find((x) => x.id === 'very-severe-febrile').actions.some((a) => a.id === 'artesunate'));
});

test('p.8 MUAC is not used to classify a child under 6 months', () => {
  const r = classifySickChild(child({ ageMonths: 2, weightKg: 4.2, nutrition: { muacMm: 108 } }));
  assert.ok(!r.classifications.some((c) => c.id.includes('malnutrition') || c.id.startsWith('no-am') || c.id === 'moderate-am'));
});

test('p.12 amoxicillin gives both syrup strengths and the penicillin-allergy rule', () => {
  const d = doses.amoxicillinChild(6, 7.5);
  assert.equal(d.conc, '250 mg/5 ml');
  assert.match(d.altSyrup, /10 ml of 125 mg\/5 ml/);
  assert.match(d.allergy, /Penicillin allergy/);
});

/* ------------------------------------------------------------------ */
/* Prescriber-safety: outside the chart tables, no row is reused        */
/* ------------------------------------------------------------------ */

test('p.27 a weight outside the infant IM table is calculated, never taken from the top row', () => {
  // 0.9 kg preterm: the old fallback handed it the 4 – <4.5 kg row (1.3 ml ampicillin).
  const tiny = doses.imAmpGentInfant(0.9, 5);
  assert.match(tiny.warning, /outside the chart/i);
  assert.equal(tiny.amp, '0.25 ml');   // 45 mg at 200 mg/ml
  assert.equal(tiny.gent, '0.45 ml');  // 4.5 mg at 10 mg/ml
  // 6 kg 2-month-old: also outside the table, must not be under-dosed from the top row.
  const big = doses.imAmpGentInfant(6, 45);
  assert.equal(big.amp, '1.5 ml');     // 300 mg
  assert.equal(big.gent, '4.5 ml');    // 45 mg at 7.5 mg/kg
  // Inside the table the chart row still wins.
  assert.equal(doses.imAmpGentInfant(3.2, 21).amp, '1.0 ml');
});

test('p.19 Plan B without a weight uses the chart age row, not the infant volume', () => {
  assert.match(doses.planB_ors(undefined, 30), /960 – 1600 ml/);
  assert.match(doses.planB_ors(undefined, 18), /800 – 960 ml/);
  assert.match(doses.planB_ors(undefined, 8), /450 – 800 ml/);
  assert.match(doses.planB_ors(undefined, 2), /200 – 450 ml/);
  assert.equal(doses.planB_ors(8), '450 – 800 ml');
});

test('p.12 ciprofloxacin is calculated at 15 mg/kg when the weight is known', () => {
  const d = doses.ciprofloxacin(30, 12);
  assert.equal(d.amount, '180 mg per dose (15 mg/kg)');
  assert.equal(d.basis, 'weight');
  assert.match(d.note, /suspension/);
  assert.equal(doses.ciprofloxacin(30).basis, 'age');
});

test('p.6 a SAM child is warned off the standard Plan B/C volumes', () => {
  const r = classifySickChild(child({ ageMonths: 18, weightKg: 8, nutrition: { muacMm: 108, appetite: 'pass' }, diarrhoea: { present: true, condition: 'restless', sunkenEyes: true, drinking: 'eagerly', skinPinch: 'slow' } }));
  const some = r.classifications.find((c) => c.id === 'some-dehydration');
  assert.ok(some.notes.some((n) => /ReSoMal/.test(n)));
});

test('p.17 a convulsing child gets oxygen, sugar and a repeat diazepam instruction', () => {
  const r = classifySickChild(child({ danger: { convulsingNow: true } }));
  const c = r.classifications.find((x) => x.id === 'very-severe-disease');
  assert.ok(c.actions.some((a) => a.id === 'oxygen' && /oxygen/i.test(a.text)));
  assert.ok(c.actions.some((a) => a.id === 'sugar' && /sugar water/i.test(a.text)));
  assert.ok(/repeat the same dose after 10 minutes/.test(c.actions.find((a) => a.id === 'diazepam').text));
});

/* ------------------------------------------------------------------ */
/* Safety flags outside the chart                                      */
/* ------------------------------------------------------------------ */

const pneu = (history) => classifySickChild(child({
  ageMonths: 12, weightKg: 9.5,
  cough: { present: true, days: 2, breaths: 46 },
  history,
}));

test('penicillin allergy withholds amoxicillin and says what to do', () => {
  const r = pneu({ penicillinAllergy: true });
  const a = r.classifications.find((c) => c.id === 'pneumonia').actions.find((x) => x.id === 'amox');
  assert.match(a.text, /Do NOT give amoxicillin/);
  assert.match(a.dose.hold, /second-line/);
});

test('penicillin allergy also flags the ampicillin in the IM block', () => {
  const r = classifySickChild(child({ ageMonths: 12, weightKg: 9.5, cough: { present: true, days: 2, breaths: 40, stridor: true }, history: { penicillinAllergy: true } }));
  const a = r.classifications.find((c) => c.id === 'severe-pneumonia').actions.find((x) => x.id === 'abx');
  assert.match(a.dose.note, /Ampicillin is a penicillin/);
});

test('a paracetamol dose already given is not repeated inside 4 hours', () => {
  const r = classifySickChild(child({ fever: { present: true, malariaRisk: 'none' }, history: { antipyreticGiven: true } }));
  const a = r.classifications.find((c) => c.id === 'fever').actions.find((x) => x.id === 'para-now');
  assert.match(a.dose.given, /do not repeat within 4 hours/);
});

test('vitamin A and mebendazole given recently are held, not re-dosed', () => {
  const r = classifySickChild(child({
    fever: { present: true, measlesNow: true },
    anaemia: { pallor: 'some' },
    history: { vitAWithinMonth: true, mebendazoleWithin6mo: true },
  }));
  const va = r.classifications.flatMap((c) => c.actions).find((a) => a.id === 'vitA');
  const meb = r.classifications.flatMap((c) => c.actions).find((a) => a.id === 'meb');
  assert.match(va.dose.hold, /past month/);
  assert.match(meb.dose.hold, /past 6 months/);
});

test('prematurity adds the neonatal gentamicin interval', () => {
  const r = classifyYoungInfant(infant({ weightKg: 2.2, ageDays: 5, severe: { notFeedingWell: true }, history: { preterm: true } }));
  const a = r.classifications.find((c) => c.id === 'very-severe-disease-infant').actions.find((x) => x.id === 'im-abx');
  assert.match(a.dose.preterm, /24-hourly/);
});
