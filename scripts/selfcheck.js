#!/usr/bin/env node
/**
 * Static + invariant self-check for the IMCI app.
 * Verifies that every classification is well-formed, that the dose tables
 * answer for every age band, and that the offline asset list matches disk.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { classifySickChild, classifyYoungInfant, doses, FAST_BREATHING, anyDangerSigns } from '../assets/engine.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let failures = 0;
const ok = (cond, msg) => {
  if (!cond) { failures++; console.log(`  FAIL  ${msg}`); }
};

/* 1. Dose tables answer for every age band. */
for (const fn of ['amoxicillinChild', 'ciprofloxacin', 'paracetamolChild', 'vitaminA', 'iron', 'diazepam', 'artesunateSupp', 'imAmpGentChild', 'cotrimoxazole']) {
  for (let m = 0; m <= 59; m++) {
    const v = doses[fn](m);
    const nonEmpty = typeof v === 'string' ? v.length > 0 : v && typeof v === 'object' && Object.values(v).some((x) => x !== null && x !== '' && x !== '—');
    ok(nonEmpty, `${fn}(${m}) returned nothing`);
  }
}
for (let kg = 1; kg <= 25; kg += 0.5) {
  ok(!!doses.planB_ors(kg), `planB_ors(${kg})`);
  ok(!!doses.artemetherLumefantrine(kg), `artemetherLumefantrine(${kg})`);
  ok(!!doses.rutf(kg), `rutf(${kg})`);
}
ok(doses.imAmpGentInfant(3.2, 3).gent && doses.imAmpGentInfant(3.2, 21).gent, 'infant gentamicin table');

/* 2. Classification invariants over a wide sweep of inputs. */
const colors = new Set(['pink', 'yellow', 'green']);
const ALLER = [true, false];

function check(r, label) {
  ok(Array.isArray(r.classifications), `${label}: no classifications array`);
  const seen = new Set();
  for (const c of r.classifications) {
    ok(c.id && c.label && c.group, `${label}: malformed classification`);
    ok(colors.has(c.color), `${label}: bad colour on ${c.id}`);
    ok(!seen.has(c.id), `${label}: duplicate ${c.id}`);
    seen.add(c.id);
    ok(Array.isArray(c.actions), `${label}: ${c.id} actions not an array`);
    for (const a of c.actions) {
      ok(a.text && typeof a.text === 'string', `${label}: ${c.id} action without text`);
      ok(a.when !== false, `${label}: ${c.id} kept an action that does not apply`);
    }
    if (c.color === 'pink') ok(r.urgentReferral === true, `${label}: pink ${c.id} but not an urgent referral`);
  }
  ok(Number.isInteger(r.followUpDays) && r.followUpDays > 0, `${label}: bad follow-up ${r.followUpDays}`);
  ok(r.primary && colors.has(r.primary.color), `${label}: no primary classification`);
}

let cases = 0;
for (let age = 2; age <= 59; age += 3) {
  for (const danger of ALLER) {
    for (const fast of ALLER) {
      for (const blood of ALLER) {
        for (const pallor of ['none', 'some', 'severe']) {
          const r = classifySickChild({
            ageMonths: age,
            weightKg: 4 + age * 0.25,
            tempC: 38,
            danger: { lethargic: danger },
            cough: { present: true, days: 2, breaths: fast ? FAST_BREATHING(age) : FAST_BREATHING(age) - 1 },
            diarrhoea: { present: true, days: 3, bloodInStool: blood, condition: danger ? 'lethargic' : 'normal', sunkenEyes: fast, drinking: 'normal', skinPinch: 'normal' },
            fever: { present: true, days: 2, malariaRisk: 'high', test: blood ? 'positive' : 'negative' },
            ear: { present: true, discharge: blood, dischargeDays: 3 },
            nutrition: { muacMm: pallor === 'severe' ? 108 : pallor === 'some' ? 120 : 132, appetite: 'pass' },
            anaemia: { pallor },
            hiv: { motherStatus: 'unknown' },
          });
          check(r, `child ${age}mo d=${danger} f=${fast} b=${blood} p=${pallor}`);
          cases++;
        }
      }
    }
  }
}

for (let days = 0; days <= 59; days += 2) {
  for (const sick of ALLER) {
    const r = classifyYoungInfant({
      ageMonths: days / 30.44,
      ageDays: days,
      weightKg: 1.2 + days * 0.06,
      tempC: sick ? 38.2 : 36.8,
      severe: { notFeedingWell: sick, breaths: sick ? 64 : 40 },
      jaundice: { present: sick, onsetUnder24h: sick },
      diarrhoea: { present: sick, condition: sick ? 'lethargic' : 'normal', sunkenEyes: sick, skinPinch: sick ? 'verySlow' : 'normal' },
      feeding: { feedsPerDay: sick ? 5 : 9 },
      hiv: { motherStatus: 'negative' },
    });
    check(r, `infant ${days}d sick=${sick}`);
    cases++;
  }
}

/* 3. Offline asset list matches files on disk. */
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const listed = [...sw.matchAll(/'\.\/([^']*)'/g)].map((m) => m[1]).filter(Boolean);
for (const rel of listed) {
  const p = path.join(ROOT, rel);
  ok(fs.existsSync(p), `sw.js precaches a missing file: ${rel}`);
}

/* 4. index.html references resolve. */
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
for (const m of html.matchAll(/(?:src|href)="([^"#?]+)"/g)) {
  const rel = m[1];
  if (/^https?:/.test(rel)) continue;
  ok(fs.existsSync(path.join(ROOT, rel)), `index.html references a missing file: ${rel}`);
}

/* 5. No patient identifiers can be stored: the app must not use localStorage. */
const app = fs.readFileSync(path.join(ROOT, 'assets/app.js'), 'utf8');
ok(!/localStorage|sessionStorage|indexedDB/.test(app), 'app.js persists data to the device');

console.log(`\nself-check: ${cases} generated cases, ${failures} failure(s)`);
process.exit(failures ? 1 : 0);
