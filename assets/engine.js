/**
 * IMCI decision engine — WHO "Integrated Management of Childhood Illness:
 * Chart Booklet", March 2014 (ISBN 978 92 4 150682 3).
 *
 * Pure functions only: no DOM, no storage, no network. Shared by the app and
 * by the automated test suite so that what is tested is exactly what runs.
 */

export const COLORS = {
  pink: { key: 'pink', label: 'Urgent referral', css: 'pink' },
  yellow: { key: 'yellow', label: 'Treat at facility', css: 'yellow' },
  green: { key: 'green', label: 'Home care', css: 'green' },
};

const MEDIAN_KG = [[0, 3.3], [1, 4.5], [2, 5.6], [3, 6.4], [6, 7.9], [9, 8.9], [12, 9.6], [18, 10.9], [24, 12.2], [36, 14.1], [48, 16.3], [60, 18.3]];

/** Rough weight-for-age sanity check: false when the weight is far outside the
 *  range a child of that age can plausibly have (data-entry or scale-unit error). */
export function weightPlausible(ageMonths, kg) {
  if (typeof kg !== 'number' || typeof ageMonths !== 'number') return true;
  const m = Math.max(0, Math.min(60, ageMonths));
  let i = 0;
  while (i < MEDIAN_KG.length - 2 && MEDIAN_KG[i + 1][0] < m) i++;
  const [a0, w0] = MEDIAN_KG[i];
  const [a1, w1] = MEDIAN_KG[i + 1];
  const median = w0 + ((w1 - w0) * (m - a0)) / (a1 - a0);
  return kg >= median * 0.6 && kg <= median * 1.5;
}

export function expectedWeightRange(ageMonths) {
  const m = Math.max(0, Math.min(60, ageMonths));
  let i = 0;
  while (i < MEDIAN_KG.length - 2 && MEDIAN_KG[i + 1][0] < m) i++;
  const [a0, w0] = MEDIAN_KG[i];
  const [a1, w1] = MEDIAN_KG[i + 1];
  const median = w0 + ((w1 - w0) * (m - a0)) / (a1 - a0);
  return [Math.round(median * 0.6 * 10) / 10, Math.round(median * 1.5 * 10) / 10];
}

export const FAST_BREATHING = (ageMonths) => (ageMonths < 12 ? 50 : 40);

export function anyDangerSigns(d = {}) {
  return !!(d.unableToDrink || d.lethargic || d.vomitsEverything || d.convulsions || d.convulsingNow);
}

/* ------------------------------------------------------------------ */
/* Dosing tables — transcribed from the booklet, pages 12–19, 28–29    */
/* ------------------------------------------------------------------ */

const ageText = (m) => {
  if (m < 1) return 'Birth up to 1 month';
  if (m < 2) return '1 month up to 2 months';
  if (m < 12) return '2 months up to 12 months';
  if (m < 36) return '12 months up to 3 years';
  return '3 years up to 5 years';
};

export const doses = {
  /** Oral amoxicillin, twice daily for 5 days. Child chart (p.12).
   *  The booklet says "age or weight". Weight wins when it is known, because a
   *  wasted child's age band would otherwise over-dose or under-dose. */
  amoxicillinChild(m, kg) {
    const band = typeof kg === 'number' ? (kg < 10 ? 0 : kg < 14 ? 1 : 2) : m < 12 ? 0 : m < 36 ? 1 : 2;
    const rows = [
      { rowAge: '2 months up to 12 months', minM: 2, maxM: 12, kg: '4 – <10 kg', tabs: '1 tablet (250 mg)', syrup: '5 ml' },
      { rowAge: '12 months up to 3 years', minM: 12, maxM: 36, kg: '10 – <14 kg', tabs: '2 tablets (250 mg)', syrup: '10 ml' },
      { rowAge: '3 years up to 5 years', minM: 36, maxM: 60, kg: '14 – 19 kg', tabs: '3 tablets (250 mg)', syrup: '15 ml' },
    ];
    const r = rows[band];
    const mg = [250, 500, 750][band];
    const syrupFirst = typeof kg === 'number' ? kg < 10 : m < 12;
    const inAgeBand = m >= r.minM && m < r.maxM;

    const head = {
      rowAge: r.rowAge,
      // Only name the child's own age band when it differs from the dose band,
      // otherwise the card repeats itself.
      ...(inAgeBand ? {} : { childAge: ageText(m) }),
      kg: r.kg,
      basis: typeof kg === 'number' ? 'weight' : 'age',
    };
    const tail = { amount: `${mg} mg per dose` };

    if (typeof kg === 'number') {
      const perKg = mg / kg;
      tail.perKg = `${Math.round(perKg)} mg/kg/dose`;
      if (perKg > 50) {
        const targetDoseMg = Math.round((kg * 40) / 5) * 5;
        const targetMl = Math.round((targetDoseMg / 50) * 10) / 10;
        tail.note = `The chart's ${mg} mg is above the 40 mg/kg/dose target at this weight (${Math.round(perKg)} mg/kg/dose). If syrup is available, ${targetMl} ml (${targetDoseMg} mg) twice daily is the weight-based dose.`;
      }
      if (!inAgeBand) {
        tail.warning = `The weight puts this child in the ${r.rowAge} row while the age band is ${ageText(m)}; the weight-based dose is shown. Confirm the weight if this is unexpected.`;
      }
    }
    const halfStrength = `${Math.round(parseFloat(r.syrup) * 2 * 10) / 10} ml of 125 mg/5 ml`;
    const allergy = 'Penicillin allergy: do not give amoxicillin — use the national second-line antibiotic and refer.';
    if (syrupFirst) {
      return { ...head, syrup: r.syrup, conc: '250 mg/5 ml', altSyrup: halfStrength, ...tail, tablet: `${r.tabs} — only if syrup is not available`, allergy };
    }
    return { ...head, tabs: r.tabs, syrup: r.syrup, conc: '250 mg/5 ml', altSyrup: halfStrength, ...tail, allergy };
  },

  /** Oral amoxicillin for the young infant, twice daily for 5 days (p.28). */
  amoxicillinInfant(m) {
    if (m < 1) return { age: 'Birth up to 1 month', kg: '< 4 kg', syrup: '2.5 ml (125 mg/5 ml)', tablet: '1/4 tablet (250 mg) — only if syrup is not available' };
    return { age: '1 month up to 2 months', kg: '4 – <6 kg', syrup: '5 ml (125 mg/5 ml)', tablet: '1/2 tablet (250 mg) — only if syrup is not available' };
  },
  /** Ciprofloxacin for dysentery, twice daily for 3 days (p.12).
   *  The chart's tablet columns are age-based and overshoot at the bottom of each
   *  band (a 12 kg child on 250 mg gets 21 mg/kg). When a weight exists, the mg
   *  dose is calculated at 15 mg/kg and the tablet columns are labelled fallback. */
  ciprofloxacin(m, kg) {
    const chart = m < 6
      ? { age: 'Less than 6 months', tab250: '1/2 tablet', tab500: '1/4 tablet' }
      : { age: '6 months up to 5 years', tab250: '1 tablet', tab500: '1/2 tablet' };
    if (typeof kg === 'number') {
      const mg = Math.round((kg * 15) / 5) * 5;
      return {
        age: chart.age,
        basis: 'weight',
        amount: `${mg} mg per dose (15 mg/kg)`,
        target: '15 mg/kg per dose',
        tablet: `The chart's ${chart.tab250} of 250 mg is a fallback for this age band`,
        note: 'Measure from an oral suspension where available; the tablet columns are the chart’s age-based fallback, not the weight-based dose.',
      };
    }
    return { ...chart, basis: 'age', target: '15 mg/kg per dose', note: 'Disperse the tablet in a little water; oral suspension is preferred for infants.' };
  },
  /** Paracetamol for high fever (≥38.5 °C) or ear pain, every 6 hours (p.13).
   *  The booklet's table offers tablets only. Under 12 months a tablet is the
   *  wrong formulation, so the dose is calculated at 15 mg/kg and given as syrup. */
  paracetamolChild(m, kg) {
    const perMl = 24; // 120 mg / 5 ml
    if (m < 12) {
      if (typeof kg !== 'number') {
        return {
          form: 'Syrup 120 mg/5 ml',
          dose: '3 – 5 ml',
          freq: 'Every 6 hours, no more than 4 doses in 24 hours, until the fever or ear pain is gone',
          note: 'Enter a weight for an exact dose. Do not give tablets to an infant.',
        };
      }
      const mg = Math.round((kg * 15) / 5) * 5;
      const ml = Math.round((mg / perMl) * 10) / 10;
      return {
        form: 'Syrup 120 mg/5 ml',
        dose: `${ml} ml`,
        amount: `${mg} mg (15 mg/kg)`,
        freq: 'Every 6 hours, no more than 4 doses in 24 hours, until the fever or ear pain is gone',
        note: 'Do not give tablets to an infant.',
      };
    }
    if (m < 36) {
      if (typeof kg === 'number') {
        const mg = Math.round((kg * 15) / 5) * 5;
        const ml = Math.round((mg / perMl) * 10) / 10;
        const tabs = Math.round((mg / 100) * 2) / 2;
        return {
          form: 'Tablet 100 mg, or syrup 120 mg/5 ml',
          tabs: `${tabs} tablet${tabs === 1 ? '' : 's'} of 100 mg`,
          syrup: `${ml} ml`,
          amount: `${mg} mg (15 mg/kg)`,
          freq: 'Every 6 hours, no more than 4 doses in 24 hours, until the fever or ear pain is gone',
          perKg: `${Math.round(mg / kg)} mg/kg/dose`,
          ...(100 / kg < 10 ? { note: `The chart's fixed 100 mg would be ${Math.round((100 / kg) * 10) / 10} mg/kg at this weight; the weight-based dose is used instead.` } : {}),
        };
      }
      return {
        form: 'Tablet 100 mg, or syrup 120 mg/5 ml',
        tab100: '1 tablet',
        tab500: '1/4 tablet',
        syrup: `${Math.round((100 / perMl) * 10) / 10} ml`,
        amount: '100 mg per dose',
        freq: 'Every 6 hours, no more than 4 doses in 24 hours, until the fever or ear pain is gone',
        note: 'Enter a weight for an exact dose.',
      };
    }
    if (typeof kg === 'number') {
      const mg = Math.round((kg * 15) / 5) * 5;
      const ml = Math.round((mg / perMl) * 10) / 10;
      const tabs = Math.round((mg / 100) * 2) / 2;
      return {
        form: 'Tablet 100 mg, or syrup 120 mg/5 ml',
        tabs: `${tabs} tablet${tabs === 1 ? '' : 's'} of 100 mg`,
        syrup: `${ml} ml`,
        amount: `${mg} mg (15 mg/kg)`,
        freq: 'Every 6 hours, no more than 4 doses in 24 hours, until the fever or ear pain is gone',
        perKg: `${Math.round(mg / kg)} mg/kg/dose`,
        ...(150 / kg < 10 ? { note: `The chart's fixed 150 mg would be ${Math.round((150 / kg) * 10) / 10} mg/kg at this weight; the weight-based dose is used instead.` } : {}),
      };
    }
    return {
      form: 'Tablet 100 mg, or syrup 120 mg/5 ml',
      tab100: '1 1/2 tablets',
      tab500: '1/2 tablet',
      syrup: `${Math.round((150 / perMl) * 10) / 10} ml`,
      amount: '150 mg per dose',
      freq: 'Every 6 hours, no more than 4 doses in 24 hours, until the fever or ear pain is gone',
      note: 'Enter a weight for an exact dose.',
    };
  },
  /** Zinc 20 mg, daily for 14 days (Plan A, p.20). */
  zinc(m) {
    return m < 6
      ? { dose: '1/2 tablet (10 mg) once daily for 14 days', note: 'Dissolve in expressed breast milk, ORS or clean water.' }
      : { dose: '1 tablet (20 mg) once daily for 14 days', note: 'Tablet can be chewed or dissolved in a little water.' };
  },
  /** Vitamin A (p.16). */
  vitaminA(m) {
    return m < 12 ? { dose: '100 000 IU', age: '6 up to 12 months' } : { dose: '200 000 IU', age: 'One year and older' };
  },
  /** Iron, one dose daily for 14 days (p.14). */
  iron(m) {
    if (m < 4) return { age: '2 up to 4 months (4 – <6 kg)', dose: '1.00 ml iron syrup (< 1/4 tsp)' };
    if (m < 12) return { age: '4 up to 12 months (6 – <10 kg)', dose: '1.25 ml iron syrup (1/4 tsp)' };
    if (m < 36) return { age: '12 months up to 3 years (10 – <14 kg)', dose: '1/2 iron/folic acid tablet daily, or 2.00 ml syrup' };
    return { age: '3 years up to 5 years (14 – 19 kg)', dose: '1/2 iron/folic acid tablet daily, or 2.5 ml syrup' };
  },
  /** Plan B ORS volume over the first 4 hours (p.19). Age is the chart's own
   *  fallback when there is no weight — never assume an infant volume for an
   *  older child, which is what a bare "200 – 450 ml" default did. */
  planB_ors(kg, m) {
    if (typeof kg === 'number') {
      if (kg < 6) return '200 – 450 ml';
      if (kg < 10) return '450 – 800 ml';
      if (kg < 12) return '800 – 960 ml';
      return '960 – 1600 ml';
    }
    if (typeof m === 'number') {
      if (m < 4) return '200 – 450 ml (age up to 4 months)';
      if (m < 12) return '450 – 800 ml (4 months up to 12 months)';
      if (m < 24) return '800 – 960 ml (12 months up to 2 years)';
      return '960 – 1600 ml (2 years up to 5 years)';
    }
    return '200 – 1600 ml by weight — weigh the child';
  },
  /** Plan A extra fluid after each loose stool (p.20). */
  planA_fluid(m) {
    return m < 24 ? '50 – 100 ml after each loose stool' : '100 – 200 ml after each loose stool';
  },
  /** RUTF for severe acute malnutrition (p.21). */
  rutf(kg) {
    if (!kg) return null;
    if (kg < 5) return { packets: '2.0', week: '14' };
    if (kg < 7) return { packets: '2.5', week: '18' };
    if (kg < 8.5) return { packets: '3.0', week: '21' };
    if (kg < 9.5) return { packets: '3.5', week: '25' };
    if (kg < 10.5) return { packets: '4.0', week: '28' };
    if (kg < 12) return { packets: '4.5', week: '32' };
    return { packets: '5.0', week: '35' };
  },
  /** Artemether-lumefantrine, twice daily for 3 days (p.13). */
  artemetherLumefantrine(kg) {
    if (!kg) return 'Weight needed: 1 tablet per dose for 5 – <14 kg, 2 tablets for 14 – 19 kg';
    if (kg < 5) return 'Below 5 kg — outside the chart table: dose by weight and check national malaria guidance';
    if (kg < 10) return '1 tablet per dose (5 – <10 kg)';
    if (kg < 14) return '1 tablet per dose (10 – <14 kg)';
    return '2 tablets per dose (14 – <19 kg)';
  },
  /** Rectal artesunate suppository, pre-referral (p.17). */
  artesunateSupp(m) {
    if (m < 4) return '1 × 50 mg suppository';
    if (m < 12) return '2 × 50 mg suppositories';
    if (m < 24) return '2 × 50 mg or 1 × 200 mg suppository';
    return '3 × 50 mg or 1 × 200 mg suppository';
  },
  /** IM ampicillin + gentamicin for the referred child (p.17). */
  imAmpGentChild(m) {
    const note = 'Ampicillin 200 mg/ml (500 mg vial in 2.5 ml); gentamicin 40 mg/ml (adult ampoule). Check the vial before drawing up.';
    if (m < 4) return { age: '2 up to 4 months (4 – <6 kg)', amp: '1 ml', gent: '0.5 – 1.0 ml', note };
    if (m < 12) return { age: '4 up to 12 months (6 – <10 kg)', amp: '2 ml', gent: '1.1 – 1.8 ml', note };
    if (m < 36) return { age: '12 months up to 3 years (10 – <14 kg)', amp: '3 ml', gent: '1.9 – 2.7 ml', note };
    return { age: '3 years up to 5 years (14 – 19 kg)', amp: '5 ml', gent: '2.8 – 3.5 ml', note };
  },
  /** IM ampicillin + gentamicin for the young infant (p.27).
   *  The chart table covers 1 – <4.5 kg only. A preterm under 1 kg or a big
   *  2-month-old over 4.5 kg must be calculated from mg/kg — reusing the nearest
   *  row gave a 900 g baby the 4 kg dose. */
  imAmpGentInfant(kg, ageDays) {
    const rows = [
      [1, 1.5, '0.4', '0.6', '0.9'],
      [1.5, 2, '0.5', '0.9', '1.3'],
      [2, 2.5, '0.7', '1.1', '1.7'],
      [2.5, 3, '0.8', '1.4', '2.0'],
      [3, 3.5, '1.0', '1.6', '2.4'],
      [3.5, 4, '1.1', '1.9', '2.8'],
      [4, 4.5, '1.3', '2.1', '3.2'],
    ];
    const young = ageDays != null && ageDays < 7;
    const gentPerKg = young ? 5 : 7.5;
    const gentNote = young ? '5 mg/kg (age < 7 days)' : '7.5 mg/kg (age ≥ 7 days)';
    const note = 'Ampicillin 200 mg/ml (500 mg vial in 2.5 ml); gentamicin 10 mg/ml PAEDIATRIC ampoule. The adult 40 mg/ml vial would be a fourfold overdose here.';
    const r = typeof kg === 'number' ? rows.find((x) => kg >= x[0] && kg < x[1]) : null;
    if (!r) {
      const ml = (mg, conc) => `${Math.round((mg / conc) * 20) / 20} ml`;
      const out = {
        age: typeof kg === 'number' ? `Outside the chart table (1 – <4.5 kg) — calculated at ${kg} kg` : 'Enter the weight',
        amp: typeof kg === 'number' ? ml(kg * 50, 200) : 'give 50 mg/kg',
        gent: typeof kg === 'number' ? ml(kg * gentPerKg, 10) : `give ${gentPerKg} mg/kg`,
        gentNote,
        warning: 'This weight is outside the chart’s 1 – <4.5 kg table, so the dose is calculated from mg/kg instead of copied from a row. Re-check the weight and the vial strength.',
        note,
      };
      if (typeof kg === 'number') out.amount = `ampicillin ${Math.round(kg * 50)} mg, gentamicin ${Math.round(kg * gentPerKg * 10) / 10} mg`;
      return out;
    }
    const gent = young ? r[3] : r[4];
    return {
      age: `${r[0]} – <${r[1]} kg`,
      amp: `${r[2]} ml`,
      gent: `${gent} ml`,
      gentNote,
      note,
    };
  },
  /** Diazepam per rectum to stop convulsions (p.17). */
  diazepam(m) {
    const strength = '5 mg/ml (10 mg in 2 ml), per rectum';
    if (m < 6) return { age: '2 up to 6 months (5 – 7 kg)', volume: '0.5 ml', strength };
    if (m < 12) return { age: '6 up to 12 months (7 – <10 kg)', volume: '1.0 ml', strength };
    if (m < 36) return { age: '12 months up to 3 years (10 – <14 kg)', volume: '1.5 ml', strength };
    return { age: '3 years up to 5 years (14 – 19 kg)', volume: '2.0 ml', strength };
  },
  /** Cotrimoxazole prophylaxis (p.12). */
  cotrimoxazole(m) {
    if (m < 6) return { age: 'Less than 6 months', syrup: '2.5 ml', paedTab: '1 tablet (20/100 mg)', adultTab: '—' };
    return { age: '6 months up to 5 years', syrup: '5 ml', paedTab: '2 tablets (20/100 mg)', adultTab: '1/2 tablet (80/400 mg)' };
  },
  /** Nevirapine / zidovudine PMTCT prophylaxis (p.29). */
  nvp(birthWeightG, ageWeeks) {
    if (ageWeeks != null && ageWeeks > 6) return { drug: 'Nevirapine', dose: '20 mg once daily' };
    if (birthWeightG != null && birthWeightG < 2500) return { drug: 'Nevirapine or zidovudine', dose: '10 mg once daily' };
    return { drug: 'Nevirapine or zidovudine', dose: '15 mg once daily' };
  },
};

/* ------------------------------------------------------------------ */
/* Classification helpers                                              */
/* ------------------------------------------------------------------ */

const cls = (id, label, color, group, actions = [], notes = []) => ({ id, label, color, group, actions, notes: notes.filter(Boolean) });

function dehydration(a) {
  const condition = a.condition || 'normal';
  const drinking = a.drinking || 'normal';
  const pinch = a.skinPinch || 'normal';
  const severeSigns = [
    condition === 'lethargic',
    !!a.sunkenEyes,
    drinking === 'notAble' || drinking === 'poorly',
    pinch === 'verySlow',
  ].filter(Boolean).length;
  const someSigns = [
    condition === 'restless',
    !!a.sunkenEyes,
    drinking === 'eagerly',
    pinch === 'slow',
  ].filter(Boolean).length;
  if (severeSigns >= 2) return 'severe';
  if (someSigns >= 2) return 'some';
  return 'none';
}

/* ------------------------------------------------------------------ */
/* SICK CHILD — 2 months up to 5 years                                 */
/* ------------------------------------------------------------------ */

export function classifySickChild(p) {
  const m = p.ageMonths;
  const kg = p.weightKg;
  const dg = anyDangerSigns(p.danger);
  const out = [];
  let urgent = false;

  /* ---- General danger sign ---------------------------------------- */
  if (dg) {
    urgent = true;
    out.push(
      cls('very-severe-disease', 'VERY SEVERE DISEASE', 'pink', 'general danger sign', [
        { id: 'diazepam', text: 'Give diazepam (per rectum) if the child is convulsing now; repeat the same dose after 10 minutes if the convulsions continue', dose: doses.diazepam(m) },
        { id: 'oxygen', text: 'Give oxygen if available' },
        { id: 'complete', text: 'Quickly complete the assessment' },
        { id: 'prereferral', text: 'Give any pre-referral treatment immediately' },
        { id: 'sugar', text: 'Treat to prevent low blood sugar: breastfeed if the child can; if not, give expressed breast milk or 30–50 ml of sugar water (4 level teaspoons of sugar in 200 ml of clean water); if the child cannot swallow, give 50 ml by nasogastric tube, or 1 teaspoon of sugar moistened with a few drops of water under the tongue and repeated every 20 minutes' },
        { id: 'warm', text: 'Keep the child warm' },
        { id: 'refer', text: 'Refer URGENTLY.' },
      ], [
        'A child with any general danger sign needs URGENT attention; complete the assessment and any pre-referral treatment immediately so referral is not delayed.',
      ]),
    );
  }

  /* ---- Cough or difficult breathing ------------------------------- */
  const c = p.cough || {};
  if (c.present) {
    const threshold = FAST_BREATHING(m);
    const fast = typeof c.breaths === 'number' && c.breaths >= threshold;
    const indrawing = !!c.chestIndrawing;
    const stridor = !!c.stridor;
    let respSigns = fast || indrawing;

    // Wheezing with fast breathing or chest indrawing: give a trial of a
    // rapid-acting inhaled bronchodilator up to three times, 15–20 minutes
    // apart, count the breaths and look for chest indrawing again.
    let wheezeTrial = null;
    if (c.wheezing && respSigns) {
      wheezeTrial = c.wheezeAfterTrial || 'unknown';
      if (wheezeTrial === 'resolved') respSigns = false;
    }

    const coughNotes = [
      'If a pulse oximeter is available, determine oxygen saturation and refer if below 90%.',
    ];

    if (dg || stridor) {
      urgent = true;
      out.push(
        cls('severe-pneumonia', 'SEVERE PNEUMONIA OR VERY SEVERE DISEASE', 'pink', 'cough or difficult breathing', [
          { id: 'abx', text: 'Give first dose of intramuscular antibiotics (ampicillin 50 mg/kg and gentamicin 7.5 mg/kg), then refer urgently', dose: doses.imAmpGentChild(m) },
          { id: 'refer', text: 'Refer URGENTLY to hospital' },
        ], [
          'If referral is not possible, manage the child as described in the pneumonia section of the national referral guidelines or as in the WHO Pocket Book for hospital care for children.',
          ...coughNotes,
        ]),
      );
    } else if (respSigns) {
      out.push(
        cls('pneumonia', 'PNEUMONIA', 'yellow', 'cough or difficult breathing', [
          { id: 'amox', text: 'Give oral amoxicillin (first-line antibiotic) two times daily for 5 days', dose: doses.amoxicillinChild(m, kg) },
          { id: 'wheeze', text: 'If wheezing (or it disappeared after a rapidly acting bronchodilator), give an inhaled bronchodilator for 5 days', when: !!c.wheezing },
          { id: 'soothe', text: 'Soothe the throat and relieve the cough with a safe remedy' },
          { id: 'tb', text: 'If coughing for more than 14 days or recurrent wheeze, refer for possible TB or asthma assessment', when: (c.days || 0) >= 14 || !!c.recurrentWheeze },
          { id: 'return1', text: 'Advise mother when to return immediately' },
          { id: 'fu', text: 'Follow-up in 3 days', days: 3 },
        ], [
          'Oral amoxicillin for 3 days could be used in patients with fast breathing but no chest indrawing in low HIV settings.',
          'In settings where inhaled bronchodilator is not available, oral salbutamol may be tried but is not recommended for treatment of severe acute wheeze.',
          ...coughNotes,
        ]),
      );
    } else {
      out.push(
        cls('cough-cold', 'COUGH OR COLD', 'green', 'cough or difficult breathing', [
          { id: 'wheeze', text: 'If wheezing (or it disappeared after a rapidly acting bronchodilator), give an inhaled bronchodilator for 5 days', when: !!c.wheezing },
          { id: 'soothe', text: 'Soothe the throat and relieve the cough with a safe remedy' },
          { id: 'tb', text: 'If coughing for more than 14 days or recurrent wheezing, refer for possible TB or asthma assessment', when: (c.days || 0) >= 14 || !!c.recurrentWheeze },
          { id: 'return1', text: 'Advise mother when to return immediately' },
          { id: 'fu', text: 'Follow-up in 5 days if not improving', days: 5 },
        ], coughNotes),
      );
    }

    if (typeof c.spo2 === 'number' && c.spo2 < 90) {
      urgent = true;
      out.push(
        cls('hypoxaemia', 'OXYGEN SATURATION BELOW 90%', 'pink', 'cough or difficult breathing', [
          { id: 'refer', text: 'Give oxygen if available and refer URGENTLY to hospital' },
        ]),
      );
    }
  }

  /* ---- Diarrhoea --------------------------------------------------- */
  const d = p.diarrhoea || {};
  if (d.present) {
    const dz = dehydration(d);
    if (dz === 'severe') {
      urgent = true;
      out.push(
        cls('severe-dehydration', 'SEVERE DEHYDRATION', 'pink', 'diarrhoea', [
          { id: 'planC', text: 'If the child has no other severe classification: give fluid for severe dehydration (Plan C)' },
          { id: 'refer-other', text: 'If the child also has another severe classification: refer URGENTLY to hospital with mother giving frequent sips of ORS on the way', when: d.otherSevere !== false },
          { id: 'bf', text: 'Advise the mother to continue breastfeeding' },
          { id: 'cholera', text: 'If the child is 2 years or older and there is cholera in your area, give antibiotic for cholera', when: m >= 24 },
        ], ['Plan C: Ringer\'s lactate (or normal saline) 100 ml/kg — under 12 months: 30 ml/kg in 1 hour then 70 ml/kg in 5 hours; 12 months to 5 years: 30 ml/kg in 30 minutes then 70 ml/kg in 2½ hours. Repeat the first dose once if the radial pulse is still very weak. Reassess every 1–2 hours.']),
      );
    } else if (dz === 'some') {
      out.push(
        cls('some-dehydration', 'SOME DEHYDRATION', 'yellow', 'diarrhoea', [
          { id: 'planB', text: 'Give fluid, zinc supplements, and food for some dehydration (Plan B)', dose: { ors: `${doses.planB_ors(kg, m)} over the first 4 hours` } },
          { id: 'zinc', text: 'Give zinc supplements, 1 dose daily for 14 days', dose: doses.zinc(m) },
          { id: 'refer-other', text: 'If the child also has a severe classification: refer URGENTLY to hospital with mother giving frequent sips of ORS on the way', when: d.otherSevere !== false },
          { id: 'bf', text: 'Advise the mother to continue breastfeeding' },
          { id: 'ors-teach', text: 'Show the mother how to give ORS: if the child vomits, wait 10 minutes then continue more slowly. Give her enough packets to finish rehydration at home plus 2 extra' },
          { id: 'return1', text: 'Advise mother when to return immediately' },
          { id: 'fu', text: 'Follow-up in 5 days if not improving', days: 5 },
        ], ['Reassess the child after 4 hours and select the appropriate plan to continue treatment. Give the mother ORS packets to finish rehydration at home.']),
      );
    } else {
      out.push(
        cls('no-dehydration', 'NO DEHYDRATION', 'green', 'diarrhoea', [
          { id: 'planA', text: 'Give fluid, zinc supplements, and food to treat diarrhoea at home (Plan A)' },
          { id: 'fluid', text: `Give extra fluid as much as the child will take — ${doses.planA_fluid(m)}` },
          { id: 'feed', text: 'Continue feeding the child' },
          { id: 'ors-home', text: 'Teach the mother how to mix and give ORS, and give her 2 packets to use at home' },
          { id: 'zinc', text: 'Give zinc supplements', dose: doses.zinc(m) },
          { id: 'return1', text: 'Advise mother when to return immediately' },
          { id: 'fu', text: 'Follow-up in 5 days if not improving', days: 5 },
        ]),
      );
    }

    if ((d.days || 0) >= 14) {
      const severe = dz === 'severe';
      if (severe) urgent = true;
      out.push(
        cls(
          'persistent-diarrhoea',
          'PERSISTENT DIARRHOEA',
          severe ? 'pink' : 'yellow',
          'diarrhoea',
          severe
            ? [
                { id: 'dehyd', text: 'Treat dehydration before referral unless the child has another severe classification' },
                { id: 'refer', text: 'Refer to hospital' },
              ]
            : [
                { id: 'feed-pd', text: 'Advise the mother on feeding a child who has PERSISTENT DIARRHOEA' },
                { id: 'mm', text: 'Give multivitamins and minerals (including zinc) for 14 days', dose: { zinc: doses.zinc(m).dose } },
                { id: 'vitA2', text: 'Give an extra dose of Vitamin A', dose: m >= 6 ? doses.vitaminA(m) : { note: 'Under 6 months: use the national vitamin A dose for this age.' } },
                { id: 'fu', text: 'Follow-up in 5 days', days: 5 },
              ], [
                'Do not give vitamin A if the child had a dose within the past month or is on RUTF for severe acute malnutrition.',
              ],
        ),
      );
    }

    if (d.bloodInStool) {
      out.push(
        cls('dysentery', 'DYSENTERY', 'yellow', 'diarrhoea', [
          { id: 'cipro', text: 'Give oral ciprofloxacin (15 mg/kg) two times daily for 3 days', dose: doses.ciprofloxacin(m, kg) },
          { id: 'fu', text: 'Follow-up in 3 days', days: 3 },
        ]),
      );
    }
  }

  /* ---- Fever ------------------------------------------------------- */
  const f = p.fever || {};
  if (f.present) {
    const risk = f.malariaRisk || 'low';
    const test = f.test || 'notDone';
    const convulsion = dg || !!f.stiffNeck;
    const paracetamolLine = {
      id: 'para-now',
      text: 'Give paracetamol for high fever (38.5 °C or above): one dose in the clinic now, then every 6 hours until the high fever is gone',
      dose: doses.paracetamolChild(m, kg),
    };
    const paracetamolClinic = {
      id: 'para-clinic',
      text: 'Give one dose of paracetamol in the clinic for high fever (38.5 °C or above)',
      dose: doses.paracetamolChild(m, kg),
    };

    if (convulsion) {
      urgent = true;
      out.push(
        cls('very-severe-febrile', 'VERY SEVERE FEBRILE DISEASE', 'pink', 'fever', [
          { id: 'artesunate', text: 'Give the first dose of artesunate (rectal suppository or IM) or quinine for severe malaria, then refer urgently', when: risk === 'high' || test === 'positive' || (test === 'notDone' && risk !== 'none'), dose: doses.artesunateSupp(m) },
          { id: 'abx', text: 'Give first dose of an appropriate antibiotic', dose: doses.imAmpGentChild(m) },
          { id: 'sugar', text: 'Treat the child to prevent low blood sugar' },
          paracetamolClinic,
          { id: 'refer', text: 'Refer URGENTLY to hospital' },
        ], [
          'Give one dose of paracetamol in clinic for high fever (38.5 °C or above).',
        ]),
      );
    } else if (risk === 'none') {
      out.push(
        cls('fever', 'FEVER', 'green', 'fever', [
          paracetamolLine,
          { id: 'abx-bact', text: 'Give appropriate antibiotic treatment for any identified bacterial cause of fever' },
          { id: 'return1', text: 'Advise mother when to return immediately' },
          { id: 'fu2', text: 'Follow-up in 2 days if fever persists', days: 2 },
          { id: 'fu7', text: 'If fever is present every day for more than 7 days, refer for assessment' },
        ]),
      );
    } else if (test === 'positive' || (test === 'notDone' && (risk === 'high' || !f.otherBacterialCause))) {
      out.push(
        cls('malaria', 'MALARIA', 'yellow', 'fever', [
          { id: 'al', text: 'Give the first dose of the first-line oral antimalarial in the clinic and observe for one hour; repeat the dose if the child vomits within an hour', dose: { al: doses.artemetherLumefantrine(kg) } },
          { id: 'al2', text: 'Give the second dose at home after 8 hours, then twice daily for two more days' },
          { id: 'al3', text: 'Give it with food' },
          paracetamolLine,
          { id: 'abx-bact', text: 'Give appropriate antibiotic treatment for an identified bacterial cause of fever' },
          { id: 'return1', text: 'Advise mother when to return immediately' },
          { id: 'fu3', text: 'Follow-up in 3 days if fever persists', days: 3 },
          { id: 'fu7', text: 'If fever is present every day for more than 7 days, refer for assessment' },
        ], test === 'notDone' ? [
          'If no malaria test available: high malaria risk — classify as MALARIA; low malaria risk AND NO obvious cause of fever — classify as MALARIA.',
        ] : []),
      );
    } else {
      out.push(
        cls('fever-no-malaria', 'FEVER: NO MALARIA', 'green', 'fever', [
          paracetamolLine,
          { id: 'abx-bact', text: 'Give appropriate antibiotic treatment for an identified bacterial cause of fever' },
          { id: 'return1', text: 'Advise mother when to return immediately' },
          { id: 'fu3', text: 'Follow-up in 3 days if fever persists', days: 3 },
          { id: 'fu7', text: 'If fever is present every day for more than 7 days, refer for assessment' },
        ]),
      );
    }
  }

  /* ---- Measles ----------------------------------------------------- */
  if (f.measlesNow || f.measlesWithin3mo) {
    if (dg || f.cornealClouding || f.deepUlcers) {
      urgent = true;
      out.push(
        cls('complicated-measles', 'SEVERE COMPLICATED MEASLES', 'pink', 'measles', [
          { id: 'vitA', text: 'Give one dose of Vitamin A now, and record it on the child\'s card', dose: m >= 6 ? doses.vitaminA(m) : { note: 'Under 6 months: use the national vitamin A dose for this age.' } },
          { id: 'abx', text: 'Give first dose of an appropriate antibiotic', dose: doses.imAmpGentChild(m) },
          { id: 'eye', text: 'If clouding of the cornea or pus draining from the eye, apply tetracycline eye ointment' },
          { id: 'refer', text: 'Refer URGENTLY to hospital' },
        ], [
          'Other important complications of measles — pneumonia, stridor, diarrhoea, ear infection and acute malnutrition — are classified in other tables.',
        ]),
      );
    } else if (f.pusEye || f.mouthUlcers) {
      out.push(
        cls('measles-complications', 'MEASLES WITH EYE OR MOUTH COMPLICATIONS', 'yellow', 'measles', [
          { id: 'vitA', text: 'Give one dose of Vitamin A now, and record it on the child\'s card', dose: m >= 6 ? doses.vitaminA(m) : { note: 'Under 6 months: use the national vitamin A dose for this age.' } },
          { id: 'eye', text: 'If pus draining from the eye, treat eye infection with tetracycline eye ointment', when: !!f.pusEye },
          { id: 'gv', text: 'If mouth ulcers, treat with gentian violet', when: !!f.mouthUlcers },
          { id: 'fu', text: 'Follow-up in 3 days', days: 3 },
        ]),
      );
    } else {
      out.push(
        cls('measles', 'MEASLES', 'green', 'measles', [
          { id: 'vitA', text: 'Give one dose of Vitamin A now, and record it on the child\'s card', dose: m >= 6 ? doses.vitaminA(m) : { note: 'Under 6 months: use the national vitamin A dose for this age.' } },
        ]),
      );
    }
  }

  /* ---- Ear problem -------------------------------------------------- */
  const e = p.ear || {};
  if (e.present) {
    if (e.tenderSwelling) {
      urgent = true;
      out.push(
        cls('mastoiditis', 'MASTOIDITIS', 'pink', 'ear problem', [
          { id: 'abx', text: 'Give first dose of an appropriate antibiotic', dose: doses.imAmpGentChild(m) },
          { id: 'para', text: 'Give first dose of paracetamol for pain, then every 6 hours until the pain is gone', dose: doses.paracetamolChild(m, kg) },
          { id: 'refer', text: 'Refer URGENTLY to hospital' },
        ]),
      );
    } else if (e.discharge && (e.dischargeDays || 0) >= 14) {
      out.push(
        cls('chronic-ear', 'CHRONIC EAR INFECTION', 'yellow', 'ear problem', [
          { id: 'wick', text: 'Dry the ear by wicking' },
          { id: 'drops', text: 'Treat with topical quinolone eardrops for 14 days' },
          { id: 'fu', text: 'Follow-up in 5 days', days: 5 },
        ]),
      );
    } else if ((e.discharge && (e.dischargeDays || 0) < 14) || e.pain) {
      out.push(
        cls('acute-ear', 'ACUTE EAR INFECTION', 'yellow', 'ear problem', [
          { id: 'abx', text: 'Give an antibiotic for 5 days — first-line for ear infection: oral amoxicillin', dose: { amox: doses.amoxicillinChild(m, kg) } },
          { id: 'para', text: 'Give paracetamol for pain, every 6 hours until the pain is gone', dose: doses.paracetamolChild(m, kg) },
          { id: 'wick', text: 'Dry the ear by wicking' },
          { id: 'fu', text: 'Follow-up in 5 days', days: 5 },
        ]),
      );
    } else {
      out.push(cls('no-ear', 'NO EAR INFECTION', 'green', 'ear problem', [{ id: 'none', text: 'No treatment' }]));
    }
  }

  /* ---- Anaemia ------------------------------------------------------ */
  const an = p.anaemia || {};
  const pallor = an.pallor || 'none';
  if (pallor === 'severe') {
    urgent = true;
    out.push(
      cls('severe-anaemia', 'SEVERE ANAEMIA', 'pink', 'anaemia', [
        { id: 'refer', text: 'Refer URGENTLY to hospital' },
        { id: 'sickle', text: 'Assess for sickle cell anaemia if common in your area' },
      ]),
    );
  } else if (pallor === 'some') {
    out.push(
      cls('anaemia', 'ANAEMIA', 'yellow', 'anaemia', [
        { id: 'iron', text: 'Give iron, one dose daily for 14 days', dose: doses.iron(m) },
        { id: 'meb', text: 'Give mebendazole 500 mg as a single dose in clinic, if hookworm or whipworm are a problem in your area, the child is 1 year or older, and has had no dose in the previous 6 months', when: m >= 12, dose: { dose: '500 mg single dose' } },
        { id: 'return1', text: 'Advise mother when to return immediately' },
        { id: 'fu14', text: 'Follow-up in 14 days', days: 14 },
      ], [
        'If the child has severe acute malnutrition and is receiving RUTF, do not give iron because RUTF already contains an adequate amount of iron.',
      ]),
    );
  } else {
    out.push(
      cls('no-anaemia', 'NO ANAEMIA', 'green', 'anaemia', []),
    );
  }

  /* ---- HIV ---------------------------------------------------------- */
  const hiv = classifyHiv(p.hiv || {}, m, false, kg, p.ageDays);
  if (hiv) out.push(hiv);

  /* ---- Acute malnutrition (last: needs other severe classifications) */
  const n = p.nutrition || {};
  const z = typeof n.wfhZ === 'number' ? n.wfhZ : null;
  // MUAC cut-offs are validated for 6–59 months only.
  const muac = typeof n.muacMm === 'number' && m >= 6 ? n.muacMm : null;
  const sam = !!n.oedemaBothFeet || !!n.severeWasting || (z !== null && z < -3) || (muac !== null && muac < 115);
  const mam = !sam && ((z !== null && z >= -3 && z < -2) || (muac !== null && muac >= 115 && muac < 125));

  if (sam) {
    const otherSevere = out.some((o) => o.color === 'pink' && o.id !== 'very-severe-disease');
    const pneumoniaIndrawing = out.some((o) => o.id === 'pneumonia') && !!(p.cough && p.cough.chestIndrawing);
    const complication =
      dg ||
      otherSevere ||
      pneumoniaIndrawing ||
      !!n.medicalComplication ||
      n.appetite === 'fail' ||
      (m < 6 && !!n.breastfeedingProblem);

    if (complication) {
      urgent = true;
      out.push(
        cls('complicated-sam', 'COMPLICATED SEVERE ACUTE MALNUTRITION', 'pink', 'malnutrition', [
          { id: 'abx', text: 'Give first dose of appropriate antibiotic', dose: doses.imAmpGentChild(m) },
          { id: 'sugar', text: 'Treat the child to prevent low blood sugar' },
          { id: 'warm', text: 'Keep the child warm' },
          { id: 'refer', text: 'Refer URGENTLY to hospital' },
        ]),
      );
    } else {
      out.push(
        cls('uncomplicated-sam', 'UNCOMPLICATED SEVERE ACUTE MALNUTRITION', 'yellow', 'malnutrition', [
          { id: 'amox-sam', text: 'Give oral antibiotics for 5 days (amoxicillin is first-line)', dose: doses.amoxicillinChild(m, kg) },
          { id: 'rutf', text: 'Give ready-to-use therapeutic food for a child aged 6 months or more', when: m >= 6, dose: doses.rutf(kg) },
          { id: 'counsel-feed', text: 'Counsel the mother on how to feed the child' },
          { id: 'tb', text: 'Assess for possible TB infection' },
          { id: 'return1', text: 'Advise mother when to return immediately' },
          { id: 'fu7', text: 'Follow up in 7 days', days: 7 },
        ]),
      );
    }
  } else if (mam) {
    out.push(
      cls('moderate-am', 'MODERATE ACUTE MALNUTRITION', 'yellow', 'malnutrition', [
        { id: 'counsel-feed', text: "Assess the child's feeding and counsel the mother on the feeding recommendations" },
        { id: 'fu7', text: 'If feeding problem, follow up in 7 days' },
        { id: 'tb', text: 'Assess for possible TB infection' },
        { id: 'return1', text: 'Advise mother when to return immediately' },
        { id: 'fu30', text: 'Follow-up in 30 days' },
      ]),
    );
  } else if (z !== null || muac !== null) {
    out.push(
      cls('no-am', 'NO ACUTE MALNUTRITION', 'green', 'malnutrition', [
        { id: 'feed-2y', text: "If the child is less than 2 years old, assess the child's feeding and counsel the mother on feeding according to the feeding recommendations", when: m < 24 },
        { id: 'feed-fu', text: 'If feeding problem, follow-up in 7 days', when: m < 24 },
      ]),
    );
  }

  /* ---- Severe acute malnutrition changes every fluid plan ------------ */
  if (sam) {
    for (const o of out) {
      if (o.id === 'severe-dehydration' || o.id === 'some-dehydration' || o.id === 'no-dehydration') {
        o.notes.push('Severe acute malnutrition changes fluid management: rehydrate with ReSoMal, 5 ml/kg every 30 minutes for 2 hours, then 5–10 ml/kg/hour. The standard Plan B volumes and rapid IV rates above risk fluid overload and heart failure in this child.');
      }
    }
  }

  /* ---- p.4: chest indrawing in an HIV-exposed or infected child ----- */
  const hivNow = out.find((o) => o.id === 'confirmed-hiv' || o.id === 'hiv-exposed');
  if (hivNow && p.cough && p.cough.chestIndrawing) {
    const pneu = out.find((o) => o.id === 'pneumonia');
    if (pneu) {
      urgent = true;
      pneu.actions = pneu.actions.filter((a) => a.id !== 'hiv-indrawing');
      pneu.actions.splice(1, 0,
        { id: 'amox-first', text: 'Give first dose of amoxicillin' },
        { id: 'refer-hiv', text: 'Chest indrawing in an HIV-exposed or infected child: refer' },
      );
    }
  }

  applyHistory(out, p.history, false);

  /* ---- Drop actions whose condition is not met ------------------------ */
  for (const o of out) o.actions = o.actions.filter((a) => a.when !== false);

  /* ---- RUTF and iron are mutually exclusive --------------------------- */
  if (out.some((o) => o.id === 'uncomplicated-sam' || o.id === 'complicated-sam')) {
    for (const o of out) o.actions = o.actions.filter((a) => a.id !== 'iron');
  }

  /* ---- Follow-up interval ------------------------------------------- */
  const days = followUpDays(out, m);
  const urgentAny = urgent || out.some((o) => o.color === 'pink');

  return {
    route: 'child',
    ageMonths: m,
    weightKg: kg,
    classifications: out,
    urgentReferral: urgentAny,
    followUpDays: days,
    primary: primaryOf(out),
  };
}

/* ------------------------------------------------------------------ */
/* SICK YOUNG INFANT — up to 2 months                                  */
/* ------------------------------------------------------------------ */

export function classifyYoungInfant(p) {
  const m = p.ageMonths;
  const kg = p.weightKg;
  const s = p.severe || {};
  const out = [];
  let urgent = false;

  const vsevere =
    !!s.notFeedingWell ||
    !!s.convulsions ||
    (typeof s.breaths === 'number' && s.breaths >= 60) ||
    !!s.severeChestIndrawing ||
    (typeof p.tempC === 'number' && (p.tempC >= 37.5 || p.tempC < 35.5)) ||
    !!s.noMovement ||
    !!s.movementOnlyWhenStimulated ||
    !!s.grunting;

  if (vsevere) {
    urgent = true;
    out.push(
      cls('very-severe-disease-infant', 'VERY SEVERE DISEASE', 'pink', 'very severe disease', [
        { id: 'im-abx', text: 'Give first dose of intramuscular antibiotics (ampicillin 50 mg/kg and gentamicin 7.5 mg/kg)', dose: doses.imAmpGentInfant(kg, p.ageDays) },
        { id: 'sugar', text: 'Treat to prevent low blood sugar: breastfeed if the infant can; otherwise give 20–50 ml (10 ml/kg) of expressed breast milk, or sugar water (4 level teaspoons of sugar in 200 ml of clean water) if breast milk is not available; give it by nasogastric tube if the infant cannot swallow' },
        { id: 'refer', text: 'Refer URGENTLY to hospital' },
        { id: 'warm', text: 'Advise mother how to keep the infant warm on the way to the hospital' },
      ], [
        'If referral is not possible, manage the sick young infant as described in the national referral care guidelines or the WHO Pocket Book for hospital care for children.',
      ]),
    );
  }

  if (s.umbilicusRedPus || s.skinPustules) {
    out.push(
      cls('local-bacterial-infection', 'LOCAL BACTERIAL INFECTION', 'yellow', 'local bacterial infection', [
        { id: 'amox', text: 'Give an appropriate oral antibiotic', dose: doses.amoxicillinInfant(m) },
        { id: 'local', text: 'Teach the mother to treat local infections at home' },
        { id: 'homecare', text: 'Advise mother to give home care for the young infant' },
        { id: 'fu', text: 'Follow up in 2 days', days: 2 },
      ], [
        'Home treatment: wash hands, gently wash off pus and crusts with soap and water, dry the area, paint the skin or umbilicus with full-strength gentian violet (0.5%), wash hands — twice daily for 5 days. Tell her to return if the infection worsens.',
      ]),
    );
  }
  if (!vsevere && !s.umbilicusRedPus && !s.skinPustules) {
    out.push(
      cls('severe-disease-unlikely', 'SEVERE DISEASE OR LOCAL INFECTION UNLIKELY', 'green', 'local bacterial infection', [
        { id: 'homecare', text: 'Advise mother to give home care.' },
      ]),
    );
  }

  /* ---- Jaundice ------------------------------------------------------ */
  const j = p.jaundice || {};
  if (j.present) {
    if (j.onsetUnder24h || j.palmsSolesYellow) {
      urgent = true;
      out.push(
        cls('severe-jaundice', 'SEVERE JAUNDICE', 'pink', 'jaundice', [
          { id: 'sugar', text: 'Treat to prevent low blood sugar' },
          { id: 'refer', text: 'Refer URGENTLY to hospital' },
          { id: 'warm', text: 'Advise mother how to keep the infant warm on the way to the hospital' },
        ]),
      );
    } else {
      out.push(
        cls('jaundice', 'JAUNDICE', 'yellow', 'jaundice', [
          { id: 'homecare', text: 'Advise the mother to give home care for the young infant' },
          { id: 'return-yellow', text: 'Advise mother to return immediately if palms and soles appear yellow' },
          { id: 'refer14', text: 'If the young infant is older than 14 days, refer to a hospital for assessment', when: (p.ageDays || m * 30) > 14 },
          { id: 'fu1', text: 'Follow-up in 1 day', days: 1 },
        ]),
      );
    }
  } else {
    out.push(cls('no-jaundice', 'NO JAUNDICE', 'green', 'jaundice', [
      { id: 'homecare', text: 'Advise the mother to give home care for the young infant' },
    ]));
  }

  /* ---- Diarrhoea ----------------------------------------------------- */
  const d = p.diarrhoea || {};
  if (d.present) {
    const dz = dehydration(d);
    if (dz === 'severe') {
      urgent = true;
      out.push(
        cls('severe-dehydration', 'SEVERE DEHYDRATION', 'pink', 'diarrhoea', [
          { id: 'planC', text: 'If the infant has no other severe classification: give fluid for severe dehydration (Plan C)' },
          { id: 'refer', text: 'If the infant also has another severe classification: refer URGENTLY to hospital with mother giving frequent sips of ORS on the way' },
          { id: 'bf', text: 'Advise the mother to continue breastfeeding' },
        ], ['Plan C: Ringer\'s lactate (or normal saline) 100 ml/kg — under 12 months: 30 ml/kg in 1 hour then 70 ml/kg in 5 hours; 12 months to 5 years: 30 ml/kg in 30 minutes then 70 ml/kg in 2½ hours. Repeat the first dose once if the radial pulse is still very weak. Reassess every 1–2 hours.']),
      );
    } else if (dz === 'some') {
      out.push(
        cls('some-dehydration', 'SOME DEHYDRATION', 'yellow', 'diarrhoea', [
          { id: 'planB', text: 'Give fluid and breast milk for some dehydration (Plan B)', dose: { ors: `${doses.planB_ors(kg, m)} over the first 4 hours` } },
          { id: 'refer-other', text: 'If the infant has any severe classification: refer URGENTLY to hospital with mother giving frequent sips of ORS on the way' },
          { id: 'bf', text: 'Advise the mother to continue breastfeeding' },
          { id: 'return1', text: 'Advise mother when to return immediately' },
          { id: 'fu2', text: 'Follow-up in 2 days if not improving', days: 2 },
        ]),
      );
    } else {
      out.push(
        cls('no-dehydration', 'NO DEHYDRATION', 'green', 'diarrhoea', [
          { id: 'planA', text: 'Give fluids to treat diarrhoea at home and continue breastfeeding (Plan A)' },
          { id: 'return1', text: 'Advise mother when to return immediately' },
          { id: 'fu2', text: 'Follow-up in 2 days if not improving', days: 2 },
        ]),
      );
    }
  }

  /* ---- HIV ------------------------------------------------------------ */
  const hiv = classifyHiv(p.hiv || {}, m, true, kg, p.ageDays);
  if (hiv) out.push(hiv);

  /* ---- Feeding / low weight ------------------------------------------ */
  const f = p.feeding || {};
  if (!vsevere) {
    const feedingProblem =
      f.breastfed === false ||
      !!f.notAttached ||
      !!f.notSuckling ||
      (typeof f.feedsPerDay === 'number' && f.feedsPerDay < 8) ||
      !!f.otherFoods ||
      !!f.lowWeight ||
      !!f.thrush;
    if (feedingProblem) {
      out.push(
        cls('feeding-problem', 'FEEDING PROBLEM OR LOW WEIGHT', 'yellow', 'feeding', [
          { id: 'position', text: 'If not well attached or not suckling effectively, teach correct positioning and attachment', when: f.notAttached || f.notSuckling },
          { id: 'express', text: 'If not able to attach well immediately, teach the mother to express breast milk and feed by a cup', when: f.notAttached || f.notSuckling },
          { id: 'freq', text: 'If breastfeeding less than 8 times in 24 hours, advise to increase frequency of feeding — breastfeed as often and as long as the infant wants, day and night', when: typeof f.feedsPerDay === 'number' && f.feedsPerDay < 8 },
          { id: 'other-foods', text: 'If receiving other foods or drinks, counsel the mother about breastfeeding more, reducing other foods or drinks, and using a cup', when: !!f.otherFoods },
          { id: 'relactation', text: 'If not breastfeeding at all, refer for breastfeeding counselling and possible relactation; advise about correctly preparing breast-milk substitutes and using a cup', when: f.breastfed === false },
          { id: 'warm', text: 'If low weight for age: advise the mother how to feed and keep the infant warm at home', when: !!f.lowWeight },
          { id: 'thrush', text: 'If thrush, teach the mother to treat thrush at home', when: !!f.thrush },
          { id: 'homecare', text: 'Advise mother to give home care for the young infant' },
          { id: 'fu2', text: 'Follow up any feeding problem or thrush in 2 days', days: 2 },
          { id: 'fu14', text: 'Follow up low weight for age in 14 days', when: !!f.lowWeight },
        ], [
          'Home care of thrush: paint the mouth with half-strength gentian violet (0.25%) using a soft cloth wrapped around the finger, four times daily for 7 days.',
          'Unless not breastfeeding because the mother is HIV positive.',
        ]),
      );
    } else {
      out.push(
        cls('no-feeding-problem', 'NO FEEDING PROBLEM', 'green', 'feeding', [
          { id: 'homecare', text: 'Advise mother to give home care for the young infant' },
          { id: 'praise', text: 'Praise the mother for feeding the infant well' },
        ]),
      );
    }
  }

  applyHistory(out, p.history, true);

  for (const o of out) o.actions = o.actions.filter((a) => a.when !== false);

  const days = followUpDays(out, m);
  return {
    route: 'infant',
    ageMonths: m,
    weightKg: kg,
    classifications: out,
    urgentReferral: urgent || out.some((o) => o.color === 'pink'),
    followUpDays: days,
    primary: primaryOf(out),
  };
}

/* ------------------------------------------------------------------ */
/* Shared sub-classifications                                          */
/* ------------------------------------------------------------------ */

const p_ageWeeks = (ageDays) => (typeof ageDays === 'number' ? ageDays / 7 : null);

export function classifyHiv(h, ageMonths, isInfant, weightKg, ageDays) {
  const mother = h.motherStatus || 'unknown';
  const viro = h.childVirological || 'notDone';
  const sero = h.childSerological || 'notDone';
  const tested = viro !== 'notDone' || sero !== 'notDone';

  const confirmed = viro === 'positive' || (sero === 'positive' && ageMonths >= 18);
  if (confirmed) {
    return cls('confirmed-hiv', 'CONFIRMED HIV INFECTION', 'yellow', 'HIV', isInfant
      ? [
          { id: 'ctx2', text: 'Give cotrimoxazole prophylaxis from age 4–6 weeks' },
          { id: 'art', text: 'Give HIV ART and care' },
          { id: 'homecare', text: 'Advise the mother on home care' },
          { id: 'fu', text: 'Follow-up regularly as per national guidelines' },
        ]
      : [
          { id: 'art', text: 'Initiate ART treatment and HIV care' },
          { id: 'ctx', text: 'Give cotrimoxazole prophylaxis once daily', dose: doses.cotrimoxazole(ageMonths) },
          { id: 'feed', text: "Assess the child's feeding and provide appropriate counselling to the mother" },
          { id: 'homecare', text: 'Advise the mother on home care' },
          { id: 'tb', text: 'Assess or refer for TB assessment and INH preventive therapy' },
          { id: 'fu', text: 'Follow-up regularly as per national guidelines' },
        ], [
      'Give cotrimoxazole prophylaxis to all HIV-infected and HIV-exposed children until confirmed negative after cessation of breastfeeding.',
    ]);
  }

  const exposed =
    viro !== 'positive' &&
    ((mother === 'positive' &&
      (h.breastfeedingNow || h.breastfeedingAtTest || (!tested && sero !== 'negative'))) ||
      (sero === 'positive' && ageMonths < 18));
  if (exposed) {
    return cls('hiv-exposed', 'HIV EXPOSED', 'yellow', 'HIV', isInfant
      ? [
          { id: 'ctx2', text: 'Give cotrimoxazole prophylaxis from age 4–6 weeks' },
          { id: 'arv', text: 'Start or continue PMTCT ARV prophylaxis as per national recommendations', dose: doses.nvp(weightKg ? weightKg * 1000 : null, p_ageWeeks(ageDays)) },
          { id: 'test', text: 'Do virological test at age 4–6 weeks, or repeat 6 weeks after the child stops breastfeeding' },
          { id: 'homecare', text: 'Advise the mother on home care' },
          { id: 'fu', text: 'Follow-up regularly as per national guidelines' },
        ]
      : [
          { id: 'ctx', text: 'Give cotrimoxazole prophylaxis once daily', dose: doses.cotrimoxazole(ageMonths) },
          { id: 'arv', text: 'Start or continue ARV prophylaxis as recommended' },
          { id: 'test', text: 'Do virological test to confirm HIV status' },
          { id: 'feed', text: "Assess the child's feeding and provide appropriate counselling to the mother" },
          { id: 'homecare', text: 'Advise the mother on home care' },
          { id: 'fu', text: 'Follow-up regularly as per national guidelines' },
        ], [
      'If the virological test is negative, repeat the test 6 weeks after breastfeeding has stopped; if the serological test is positive, do a virological test as soon as possible.',
      isInfant
        ? 'If breastfeeding: give NVP for 6 weeks beginning at birth or when HIV exposure is recognised. If not breastfeeding: give NVP or ZDV for 4–6 weeks.'
        : 'Initiate triple ART for all pregnant and lactating women with HIV infection, and put their infants on ART prophylaxis from birth for 6 weeks if breastfeeding or 4–6 weeks if on replacement feeding.',
    ]);
  }

  if (mother === 'negative' || viro === 'negative' || (sero === 'negative' && mother !== 'positive')) {
    return cls('hiv-unlikely', 'HIV INFECTION UNLIKELY', 'green', 'HIV', [
      { id: 'treat', text: 'Treat, counsel and follow-up existing infections' },
    ]);
  }
  return null;
}

/**
 * Safety flags that sit outside the IMCI chart but change what may be given:
 * penicillin allergy, a paracetamol dose already taken, vitamin A or
 * mebendazole already given, prematurity.
 */
function applyHistory(out, h, isInfant) {
  if (!h) return;
  for (const c of out) {
    for (const a of c.actions) {
      if (h.penicillinAllergy && (a.id === 'amox' || a.id === 'amox-sam')) {
        a.text = 'Do NOT give amoxicillin — known penicillin allergy. Give the national second-line antibiotic and refer if severe';
        a.dose = { hold: 'Penicillin allergy: amoxicillin withheld. Use the national second-line for pneumonia and ear infection.' };
      }
      if (h.penicillinAllergy && a.dose && a.dose.amox) {
        a.text = 'Do NOT give amoxicillin — known penicillin allergy. Give the national second-line antibiotic and refer if severe';
        a.dose = { hold: 'Penicillin allergy: amoxicillin withheld.' };
      }
      if (h.penicillinAllergy && a.dose && a.dose.amp) {
        a.dose = { ...a.dose, note: 'Ampicillin is a penicillin: for this child use the national alternative (for example ceftriaxone) and refer.' };
      }
      if (h.antipyreticGiven && (a.id === 'para-now' || a.id === 'para-clinic')) {
        a.dose = { ...a.dose, given: 'A paracetamol dose was already given — do not repeat within 4 hours of it.' };
      }
      if (h.vitAWithinMonth && a.id === 'vitA') a.dose = { hold: 'Not given — a vitamin A dose was given in the past month.' };
      if (h.mebendazoleWithin6mo && a.id === 'meb') a.dose = { hold: 'Not given — a mebendazole dose was given in the past 6 months.' };
      if (isInfant && h.preterm && a.dose && a.dose.gent) {
        a.dose = {
          ...a.dose,
          preterm: 'Preterm or under 2.5 kg: use the national neonatal schedule — usually 24-hourly (or 36-hourly if very preterm) and monitor levels where available.',
        };
      }
    }
  }
}

function primaryOf(list) {
  const order = { pink: 0, yellow: 1, green: 2 };
  return [...list].sort((a, b) => order[a.color] - order[b.color])[0] || null;
}

function followUpDays(list, ageMonths) {
  let d = null;
  for (const c of list) {
    for (const a of c.actions) {
      if (a.days && (d === null || a.days < d)) d = a.days;
    }
  }
  if (d === null) d = ageMonths < 2 ? 14 : 30;
  return d;
}
