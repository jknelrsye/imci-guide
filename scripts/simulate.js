#!/usr/bin/env node
/**
 * 20 simulated consultations.
 *
 * Each case is written the way a clinician would present it, and the expected
 * diagnosis and prescription are derived by hand from the WHO IMCI Chart
 * Booklet — not from the engine — so a pass is a real check.
 *
 * Run: node scripts/simulate.js
 */
import { classifySickChild, classifyYoungInfant } from '../assets/engine.js';

const child = (o) => ({
  ageMonths: 24, weightKg: 12, tempC: 36.8,
  danger: {}, cough: { present: false }, diarrhoea: { present: false },
  fever: { present: false }, ear: { present: false }, nutrition: {}, anaemia: { pallor: 'none' },
  hiv: { motherStatus: 'negative' },
  ...o,
});

const infant = (o) => ({
  route: 'infant',
  ageMonths: 1, ageDays: 21, weightKg: 3.6, tempC: 36.8,
  severe: {}, jaundice: { present: false }, diarrhoea: { present: false },
  feeding: { feedsPerDay: 9 }, hiv: { motherStatus: 'negative' },
  ...o,
});

/* expected: ids that must be present, colours that must not appear unexpectedly,
   urgent flag, one prescription assertion, follow-up days */
const cases = [
  {
    id: 'C01', title: '2 mo, convulsing now',
    input: child({ ageMonths: 2, weightKg: 4.8, danger: { convulsingNow: true } }),
    expect: {
      ids: ['very-severe-disease'], colour: 'pink', urgent: true, followUp: null,
      rx: ['diazepam', /0\.5 ml/], text: /Refer URGENTLY/,
    },
  },
  {
    id: 'C02', title: '3 mo, cough, RR 58',
    input: child({ ageMonths: 3, weightKg: 5.4, cough: { present: true, days: 2, breaths: 58 } }),
    expect: { ids: ['pneumonia'], colour: 'yellow', urgent: false, followUp: 3, rx: ['amox', /250 mg per dose/], text: /amoxicillin/i },
  },
  {
    id: 'C03', title: '8 mo, cough, RR 44 (below 50)',
    input: child({ ageMonths: 8, weightKg: 7.6, cough: { present: true, days: 2, breaths: 44 } }),
    expect: { ids: ['cough-cold'], colour: 'green', urgent: false, followUp: 5, text: /Soothe the throat/ },
  },
  {
    id: 'C04', title: '15 mo, cough with stridor',
    input: child({ ageMonths: 15, weightKg: 10.2, cough: { present: true, days: 2, breaths: 34, stridor: true } }),
    expect: { ids: ['severe-pneumonia'], colour: 'pink', urgent: true, followUp: null, rx: ['abx', /"amp":"3 ml"/], text: /Refer URGENTLY to hospital/ },
  },
  {
    id: 'C05', title: '30 mo, cough, RR 38 (below 40)',
    input: child({ ageMonths: 30, weightKg: 12.5, cough: { present: true, days: 3, breaths: 38 } }),
    expect: { ids: ['cough-cold'], colour: 'green', urgent: false, followUp: 5 },
  },
  {
    id: 'C06', title: '12 mo, 9.4 kg, cough, RR 41',
    input: child({ ageMonths: 12, weightKg: 9.4, cough: { present: true, days: 2, breaths: 41 } }),
    expect: { ids: ['pneumonia'], colour: 'yellow', urgent: false, followUp: 3, rx: ['amox', /250 mg per dose/], note: /Check the weight|check the weight|band/i },
  },
  {
    id: 'C07', title: '10 mo, diarrhoea, some dehydration',
    input: child({ ageMonths: 10, weightKg: 8.2, diarrhoea: { present: true, days: 2, condition: 'restless', sunkenEyes: true, drinking: 'eagerly', skinPinch: 'slow' } }),
    expect: { ids: ['some-dehydration'], colour: 'yellow', urgent: false, followUp: 5, rx: ['zinc', /1 tablet/], dose: ['planB', /450 – 800 ml/] },
  },
  {
    id: 'C08', title: '6 mo, diarrhoea, severe dehydration',
    input: child({ ageMonths: 6, weightKg: 6.2, diarrhoea: { present: true, days: 2, condition: 'lethargic', sunkenEyes: true, drinking: 'notAble', skinPinch: 'verySlow' } }),
    expect: { ids: ['severe-dehydration'], colour: 'pink', urgent: true, followUp: null, text: /Plan C/ },
  },
  {
    id: 'C09', title: '24 mo, diarrhoea 15 days, no dehydration',
    input: child({ ageMonths: 24, weightKg: 11.8, diarrhoea: { present: true, days: 15 } }),
    expect: { ids: ['persistent-diarrhoea'], colour: 'yellow', urgent: false, followUp: 5, text: /PERSISTENT DIARRHOEA/ },
  },
  {
    id: 'C10', title: '36 mo, bloody diarrhoea',
    input: child({ ageMonths: 36, weightKg: 13.5, diarrhoea: { present: true, days: 2, bloodInStool: true } }),
    expect: { ids: ['dysentery'], colour: 'yellow', urgent: false, followUp: 3, rx: ['cipro', /1 tablet/] },
  },
  {
    id: 'C11', title: '18 mo, fever, high risk, RDT positive',
    input: child({ ageMonths: 18, weightKg: 11, tempC: 38.9, fever: { present: true, days: 2, malariaRisk: 'high', test: 'positive' } }),
    expect: { ids: ['malaria'], colour: 'yellow', urgent: false, followUp: 3, rx: ['al', /1 tablet per dose/], text: /paracetamol/i },
  },
  {
    id: 'C12', title: '20 mo, fever, low risk, RDT negative',
    input: child({ ageMonths: 20, weightKg: 12, tempC: 38.2, fever: { present: true, days: 2, malariaRisk: 'low', test: 'negative', runnyNose: true } }),
    expect: { ids: ['fever-no-malaria'], colour: 'green', urgent: false, followUp: 3 },
  },
  {
    id: 'C13', title: '9 mo, fever + stiff neck',
    input: child({ ageMonths: 9, weightKg: 7.8, tempC: 39.4, fever: { present: true, days: 2, malariaRisk: 'high', stiffNeck: true } }),
    expect: { ids: ['very-severe-febrile'], colour: 'pink', urgent: true, followUp: null, rx: ['artesunate', /2 × 50 mg/], text: /Refer URGENTLY/ },
  },
  {
    id: 'C14', title: '12 mo, measles with mouth ulcers',
    input: child({ ageMonths: 12, weightKg: 9.5, tempC: 38.4, fever: { present: true, days: 3, malariaRisk: 'none', measlesNow: true, mouthUlcers: true } }),
    // measles says 3 days, fever says 2 if it persists — the earliest interval wins
    expect: { ids: ['measles-complications'], colour: 'yellow', urgent: false, followUp: 2, rx: ['vitA', /200 000 IU/] },
  },
  {
    id: 'C15', title: '48 mo, ear discharge 20 days',
    input: child({ ageMonths: 48, weightKg: 16, ear: { present: true, discharge: true, dischargeDays: 20 } }),
    expect: { ids: ['chronic-ear'], colour: 'yellow', urgent: false, followUp: 5, text: /quinolone/ },
  },
  {
    id: 'C16', title: '24 mo, tender swelling behind the ear',
    input: child({ ageMonths: 24, weightKg: 12, tempC: 38.6, ear: { present: true, tenderSwelling: true } }),
    expect: { ids: ['mastoiditis'], colour: 'pink', urgent: true, followUp: null, text: /Refer URGENTLY/ },
  },
  {
    id: 'C17', title: '18 mo, MUAC 108, appetite passes',
    input: child({ ageMonths: 18, weightKg: 9, nutrition: { muacMm: 108, appetite: 'pass' } }),
    expect: { ids: ['uncomplicated-sam'], colour: 'yellow', urgent: false, followUp: 7, rx: ['rutf', /3\.5/] },
  },
  {
    id: 'C18', title: '18 mo, MUAC 108 + pneumonia with indrawing',
    input: child({ ageMonths: 18, weightKg: 9, cough: { present: true, days: 2, breaths: 36, chestIndrawing: true }, nutrition: { muacMm: 108, appetite: 'pass' } }),
    expect: { ids: ['pneumonia', 'complicated-sam'], colour: 'pink', urgent: true, followUp: null, text: /Refer URGENTLY/ },
  },
  {
    id: 'C19', title: '36 mo, severe palmar pallor',
    input: child({ ageMonths: 36, weightKg: 13, anaemia: { pallor: 'severe' } }),
    expect: { ids: ['severe-anaemia'], colour: 'pink', urgent: true, followUp: null, text: /Refer URGENTLY/ },
  },
  {
    id: 'C20', title: '1 mo infant, RR 62',
    input: infant({ ageMonths: 1, ageDays: 21, weightKg: 3.4, severe: { breaths: 62 } }),
    expect: { ids: ['very-severe-disease-infant'], colour: 'pink', urgent: true, followUp: null, rx: ['im-abx', /"amp":"1\.0 ml"/], text: /Refer URGENTLY/ },
  },
];

const NEGATIVE = new Set(['no-am', 'no-anaemia', 'no-ear', 'no-jaundice', 'no-dehydration', 'no-feeding-problem', 'severe-disease-unlikely', 'hiv-unlikely']);
const rows = [];
let pass = 0;

for (const c of cases) {
  const r = c.input.route === 'infant' ? classifyYoungInfant(c.input) : classifySickChild(c.input);

  const problems = [];
  const ids = r.classifications.map((x) => x.id);
  const positive = r.classifications.filter((x) => !NEGATIVE.has(x.id));

  for (const want of c.expect.ids) {
    if (!ids.includes(want)) problems.push(`missing ${want}`);
  }
  // no unexpected problem classification of a different colour
  for (const x of positive) {
    if (!c.expect.ids.includes(x.id) && x.color !== 'green') problems.push(`unexpected ${x.id} (${x.color})`);
  }
  const primary = positive.find((x) => x.color === 'pink') || positive.find((x) => x.color === 'yellow') || positive[0] || r.classifications[0];
  if (primary && primary.color !== c.expect.colour) problems.push(`colour ${primary.color} ≠ ${c.expect.colour}`);
  if (r.urgentReferral !== c.expect.urgent) problems.push(`urgent ${r.urgentReferral} ≠ ${c.expect.urgent}`);
  if (!c.expect.urgent && c.expect.followUp != null && r.followUpDays !== c.expect.followUp) {
    problems.push(`follow-up ${r.followUpDays} ≠ ${c.expect.followUp}`);
  }

  if (c.expect.rx) {
    const [actionId, re] = c.expect.rx;
    const action = r.classifications.flatMap((x) => x.actions).find((a) => a.id === actionId);
    if (!action) problems.push(`no ${actionId} action`);
    else if (!re.test(JSON.stringify(action.dose || {}))) problems.push(`${actionId} dose ${JSON.stringify(action.dose)} !~ ${re}`);
  }
  if (c.expect.dose) {
    const [actionId, re] = c.expect.dose;
    const action = r.classifications.flatMap((x) => x.actions).find((a) => a.id === actionId);
    if (!action || !re.test(JSON.stringify(action.dose || {}))) problems.push(`${actionId} dose !~ ${re}`);
  }
  if (c.expect.text) {
    const all = r.classifications.flatMap((x) => x.actions.map((a) => a.text)).join(' | ');
    if (!c.expect.text.test(all)) problems.push(`text !~ ${c.expect.text}`);
  }
  if (c.expect.note) {
    const notes = r.classifications.flatMap((x) => x.actions.map((a) => JSON.stringify(a.dose || {}))).join(' ');
    if (!c.expect.note.test(notes)) problems.push(`note !~ ${c.expect.note}`);
  }

  const ok = problems.length === 0;
  if (ok) pass++;
  rows.push({
    id: c.id, title: c.title,
    dx: positive.map((x) => x.label).join(' + ') || r.classifications[0]?.label,
    colour: primary?.color,
    followUp: r.followUpDays,
    ok, problems,
  });
}

const pad = (s, n) => String(s).padEnd(n).slice(0, n);
console.log(`${pad('ID', 5)}${pad('CASE', 42)}${pad('DIAGNOSIS', 44)}${pad('COLOUR', 8)}${pad('FU', 4)}RESULT`);
console.log('─'.repeat(118));
for (const r of rows) {
  console.log(`${pad(r.id, 5)}${pad(r.title, 42)}${pad(r.dx, 44)}${pad(r.colour, 8)}${pad(r.followUp, 4)}${r.ok ? 'PASS' : 'FAIL — ' + r.problems.join('; ')}`);
}
console.log('─'.repeat(118));
console.log(`${pass}/${cases.length} passed`);

const fs = await import('node:fs');
fs.writeFileSync(new URL('../simulation-report.json', import.meta.url), JSON.stringify(rows, null, 2));
process.exit(pass === cases.length ? 0 : 1);
