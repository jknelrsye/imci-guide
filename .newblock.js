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
        { id: 'diazepam', text: 'Give diazepam if convulsing now', dose: doses.diazepam(m) },
        { id: 'complete', text: 'Quickly complete the assessment' },
        { id: 'prereferral', text: 'Give any pre-referral treatment immediately' },
        { id: 'sugar', text: 'Treat to prevent low blood sugar' },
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
          { id: 'abx', text: 'Give first dose of an appropriate antibiotic', dose: doses.imAmpGentChild(m) },
          { id: 'refer', text: 'Refer URGENTLY to hospital' },
        ], [
          'If referral is not possible, manage the child as described in the pneumonia section of the national referral guidelines or as in the WHO Pocket Book for hospital care for children.',
          ...coughNotes,
        ]),
      );
    } else if (respSigns) {
      out.push(
        cls('pneumonia', 'PNEUMONIA', 'yellow', 'cough or difficult breathing', [
          { id: 'amox', text: 'Give oral Amoxicillin for 5 days', dose: doses.amoxicillinChild(m, kg) },
          { id: 'wheeze', text: 'If wheezing (or it disappeared after a rapidly acting bronchodilator), give an inhaled bronchodilator for 5 days', when: !!c.wheezing },
          { id: 'hiv-indrawing', text: 'If chest indrawing in an HIV-exposed or HIV-infected child, give first dose of amoxicillin and refer', when: indrawing },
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
        ]),
      );
    } else if (dz === 'some') {
      out.push(
        cls('some-dehydration', 'SOME DEHYDRATION', 'yellow', 'diarrhoea', [
          { id: 'planB', text: 'Give fluid, zinc supplements, and food for some dehydration (Plan B)', dose: { ors: `ORS ${doses.planB_ors(kg)} over the first 4 hours` } },
          { id: 'zinc', text: 'Give zinc supplements', dose: doses.zinc(m) },
          { id: 'refer-other', text: 'If the child also has a severe classification: refer URGENTLY to hospital with mother giving frequent sips of ORS on the way', when: d.otherSevere !== false },
          { id: 'bf', text: 'Advise the mother to continue breastfeeding' },
          { id: 'return1', text: 'Advise mother when to return immediately' },
          { id: 'fu', text: 'Follow-up in 5 days if not improving', days: 5 },
        ]),
      );
    } else {
      out.push(
        cls('no-dehydration', 'NO DEHYDRATION', 'green', 'diarrhoea', [
          { id: 'planA', text: 'Give fluid, zinc supplements, and food to treat diarrhoea at home (Plan A)' },
          { id: 'fluid', text: `Extra fluid after each loose stool: ${doses.planA_fluid(m)}` },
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
                { id: 'vitA2', text: 'Give multivitamins and minerals (including zinc) for 14 days', dose: doses.zinc(m) },
                { id: 'fu', text: 'Follow-up in 5 days', days: 5 },
              ],
        ),
      );
    }

    if (d.bloodInStool) {
      out.push(
        cls('dysentery', 'DYSENTERY', 'yellow', 'diarrhoea', [
          { id: 'cipro', text: 'Give ciprofloxacin for 3 days', dose: doses.ciprofloxacin(m) },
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
    const paracetamolLine = { id: 'para-now', text: 'Give one dose of paracetamol in clinic for high fever (38.5 °C or above)', dose: doses.paracetamolChild(m) };

    if (convulsion) {
      urgent = true;
      out.push(
        cls('very-severe-febrile', 'VERY SEVERE FEBRILE DISEASE', 'pink', 'fever', [
          { id: 'artesunate', text: 'Give first dose of artesunate or quinine for severe malaria', when: risk !== 'none', dose: doses.artesunateSupp(m) },
          { id: 'abx', text: 'Give first dose of an appropriate antibiotic', dose: doses.imAmpGentChild(m) },
          { id: 'sugar', text: 'Treat the child to prevent low blood sugar' },
          paracetamolLine,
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
          { id: 'al', text: 'Give recommended first line oral antimalarial', dose: { al: doses.artemetherLumefantrine(kg) } },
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
          { id: 'vitA', text: 'Give Vitamin A treatment', dose: doses.vitaminA(m) },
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
          { id: 'vitA', text: 'Give Vitamin A treatment', dose: doses.vitaminA(m) },
          { id: 'eye', text: 'If pus draining from the eye, treat eye infection with tetracycline eye ointment', when: !!f.pusEye },
          { id: 'gv', text: 'If mouth ulcers, treat with gentian violet', when: !!f.mouthUlcers },
          { id: 'fu', text: 'Follow-up in 3 days', days: 3 },
        ]),
      );
    } else {
      out.push(
        cls('measles', 'MEASLES', 'green', 'measles', [
          { id: 'vitA', text: 'Give Vitamin A treatment', dose: doses.vitaminA(m) },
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
          { id: 'para', text: 'Give first dose of paracetamol for pain', dose: doses.paracetamolChild(m) },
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
          { id: 'abx', text: 'Give an antibiotic for 5 days', dose: { amox: doses.amoxicillinChild(m, kg) } },
          { id: 'para', text: 'Give paracetamol for pain', dose: doses.paracetamolChild(m) },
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
        { id: 'iron', text: 'Give iron', dose: doses.iron(m) },
        { id: 'meb', text: 'Give mebendazole if the child is 1 year or older and has not had a dose in the previous 6 months', when: m >= 12 },
        { id: 'return1', text: 'Advise mother when to return immediately' },
        { id: 'fu14', text: 'Follow-up in 14 days', days: 14 },
      ], [
        'If the child has severe acute malnutrition and is receiving RUTF, do not give iron because RUTF already contains an adequate amount of iron.',
      ]),
    );
  } else {
    out.push(
      cls('no-anaemia', 'NO ANAEMIA', 'green', 'anaemia', [
        { id: 'feed-2y', text: 'If the child is less than 2 years old, assess the child\'s feeding and counsel the mother according to the feeding recommendations', when: m < 24 },
        { id: 'feed-fu', text: 'If feeding problem, follow-up in 5 days', when: m < 24 },
      ]),
    );
  }

  /* ---- HIV ---------------------------------------------------------- */
  const hiv = classifyHiv(p.hiv || {}, m, false);
  if (hiv) out.push(hiv);

  /* ---- Acute malnutrition (last: needs other severe classifications) */
  const n = p.nutrition || {};
  const z = typeof n.wfhZ === 'number' ? n.wfhZ : null;
  const muac = typeof n.muacMm === 'number' ? n.muacMm : null;
  const sam = !!n.oedemaBothFeet || (z !== null && z < -3) || (muac !== null && muac < 115);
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
          { id: 'amox-sam', text: 'Give oral antibiotics for 5 days', dose: doses.amoxicillinChild(m, kg) },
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
        { id: 'fu7', text: 'If feeding problem, follow up in 7 days', days: 7 },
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
        { id: 'im-abx', text: 'Give first dose of intramuscular antibiotics', dose: doses.imAmpGentInfant(kg, p.ageDays) },
        { id: 'sugar', text: 'Treat to prevent low blood sugar' },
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
        ]),
      );
    } else if (dz === 'some') {
      out.push(
        cls('some-dehydration', 'SOME DEHYDRATION', 'yellow', 'diarrhoea', [
          { id: 'planB', text: 'Give fluid and breast milk for some dehydration (Plan B)', dose: { ors: `ORS ${doses.planB_ors(kg)} over the first 4 hours` } },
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
  const hiv = classifyHiv(p.hiv || {}, m, true);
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
          { id: 'warm', text: 'Advise the mother how to feed and keep the low weight infant warm at home' },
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

