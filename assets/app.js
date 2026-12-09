import { classifySickChild, classifyYoungInfant, FAST_BREATHING, anyDangerSigns, weightPlausible, expectedWeightRange } from './engine.js';

/* ------------------------------------------------------------------ */
/* State                                                              */
/* ------------------------------------------------------------------ */

const S = {
  route: null,
  step: 'start',
  patient: { ageMonths: null, ageDays: null, weightKg: null, tempC: null },
  danger: {},
  cough: { present: false },
  diarrhoea: { present: false },
  fever: { present: false },
  ear: { present: false },
  nutrition: {},
  anaemia: { pallor: 'none' },
  hiv: { motherStatus: 'unknown' },
  immunisation: [],
  safety: {},
  severe: {},
  jaundice: { present: false },
  feeding: {},
};

const CHILD_STEPS = ['patient', 'safety', 'danger', 'cough', 'diarrhoea', 'fever', 'ear', 'nutrition', 'anaemia', 'hiv', 'immunisation', 'result'];
const INFANT_STEPS = ['patient', 'safety', 'severe', 'jaundice', 'diarrhoea', 'hiv', 'feeding', 'immunisation', 'result'];

const TITLES = {
  patient: 'Patient',
  safety: 'Safety checks',
  danger: 'General danger signs',
  cough: 'Cough or difficult breathing',
  diarrhoea: 'Diarrhoea',
  fever: 'Fever',
  ear: 'Ear problem',
  nutrition: 'Malnutrition',
  anaemia: 'Anaemia',
  hiv: 'HIV status',
  immunisation: 'Immunization',
  severe: 'Very severe disease',
  jaundice: 'Jaundice',
  feeding: 'Feeding',
  result: 'Classification',
  reference: 'Reference',
};

const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ------------------------------------------------------------------ */
/* Path helpers                                                       */
/* ------------------------------------------------------------------ */

function setPath(path, val) {
  const p = path.split('.');
  let o = S;
  for (let i = 0; i < p.length - 1; i++) o = o[p[i]];
  o[p[p.length - 1]] = val;
}

function getPath(path) {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), S);
}

/* ------------------------------------------------------------------ */
/* Small render helpers                                               */
/* ------------------------------------------------------------------ */

const num = (path, label, opts = {}) => `
  <div class="row" style="margin-top:${opts.mt || 16}px">
    <div style="flex:1">
      <label class="fld" for="f-${path}">${esc(label)}</label>
      <div style="display:flex;align-items:center">
        <input id="f-${path}" type="number" inputmode="decimal" data-num="${path}"
          value="${getPath(path) ?? ''}" ${opts.min != null ? `min="${opts.min}"` : ''} ${opts.max != null ? `max="${opts.max}"` : ''}
          step="${opts.step || 1}" placeholder="${opts.ph || ''}">
        <span class="unit">${esc(opts.unit || '')}</span>
      </div>
      ${opts.help ? `<p class="help small" style="margin:6px 0 0">${opts.help}</p>` : ''}
    </div>
  </div>`;

const toggle = (path, label, hint = '') => `
  <div class="switch">
    <p>${esc(label)}${hint ? `<span class="hint">${esc(hint)}</span>` : ''}</p>
    <button class="tog" data-act="toggle" data-path="${path}" aria-pressed="${!!getPath(path)}" aria-label="${esc(label)}"></button>
  </div>`;

const seg = (path, label, options, opts = {}) => `
  <div class="row" style="margin-top:${opts.mt || 16}px">
    <div style="flex:1">
      ${label ? `<label class="fld">${esc(label)}</label>` : ''}
      <div class="choices ${options.length === 2 ? 'two' : options.length === 3 ? 'three' : ''}">
        ${options
          .map(
            (o) => `<button class="opt center ${o.tone || ''}" data-act="set" data-path="${path}" data-val="${esc(o.val)}"
              aria-pressed="${getPath(path) === o.val}">${esc(o.label)}</button>`,
          )
          .join('')}
      </div>
    </div>
  </div>`;

const yesno = (path, label, opts = {}) => `
  <div class="row" style="margin-top:${opts.mt || 0}px">
    <div style="flex:1">
      ${label ? `<label class="fld">${esc(label)}</label>` : ''}
      <div class="choices two">
        <button class="opt center ${opts.tone || ''}" data-act="set" data-path="${path}" data-val="true"
          aria-pressed="${getPath(path) === true}">${esc(opts.yes || 'Yes')}</button>
        <button class="opt center" data-act="set" data-path="${path}" data-val="false"
          aria-pressed="${getPath(path) === false}">${esc(opts.no || 'No')}</button>
      </div>
    </div>
  </div>`;

function weightWarning() {
  const kg = S.patient.weightKg;
  const m = S.route === 'infant' ? (S.patient.ageDays != null ? S.patient.ageDays / 30.44 : null) : S.patient.ageMonths;
  if (typeof kg !== 'number' || typeof m !== 'number') return '';
  if (weightPlausible(m, kg)) return '';
  const [lo, hi] = expectedWeightRange(m);
  return `<div class="dose" style="margin-top:14px;border-color:#d4176f;background:#fde8f2;color:#6d0a36">
    <span><b>Check the weight:</b> ${esc(kg)} kg is far outside the expected range for ${esc(Math.round(m))} months (about ${esc(lo)}–${esc(hi)} kg). Re-weigh, or check that the scale is in kilograms, before dosing — every dose on the next screens uses this number.</span>
  </div>`;
}

const sectionHead = (path, q, help) => `
  <div class="card">
    <h2 class="q">${esc(q)}</h2>
    ${help ? `<p class="help">${esc(help)}</p>` : ''}
    ${yesno(path)}
  </div>`;

const sub = (title, body) => `<div class="card"><div class="grp" style="font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:700;margin-bottom:10px">${esc(title)}</div>${body}</div>`;

/* ------------------------------------------------------------------ */
/* Steps                                                              */
/* ------------------------------------------------------------------ */

function stepStart() {
  return `
  <div class="hero">
    <div class="logo">IMCI</div>
    <h1>IMCI Guide</h1>
    <p>Assess · Classify · Treat — offline</p>
  </div>
  <button class="sectionlink" data-act="start" data-route="child">
    <span class="ico">🧒</span>
    <span>Sick child<small>2 months up to 5 years</small></span>
    <span class="arrow">›</span>
  </button>
  <button class="sectionlink" data-act="start" data-route="infant">
    <span class="ico">👶</span>
    <span>Sick young infant<small>Up to 2 months</small></span>
    <span class="arrow">›</span>
  </button>
  <button class="sectionlink" data-act="ref">
    <span class="ico">📋</span>
    <span>Reference<small>Danger signs, doses, Plan A/B/C</small></span>
    <span class="arrow">›</span>
  </button>
  <p class="note">WHO IMCI Chart Booklet, March 2014.<br>Nothing is saved — no patient details are entered.</p>
  <p class="credit">Vcoded by Ken Jesryl C</p>`;
}

function stepPatient() {
  const infant = S.route === 'infant';
  const m = S.patient.ageMonths;
  const ageOk = infant ? S.patient.ageDays != null : m != null && m >= 2 && m <= 59;

  const ageBlock = infant
    ? `${num('patient.ageDays', 'Age', { unit: 'days', min: 0, max: 59, ph: 'e.g. 21', mt: 0 })}
       <div class="chips">
        ${[1, 7, 14, 21, 30, 45, 59].map((d) => `<button class="chip" data-act="set" data-path="patient.ageDays" data-val="${d}">${d} d</button>`).join('')}
       </div>`
    : `${num('patient.ageMonths', 'Age', { unit: 'months', min: 2, max: 59, ph: 'e.g. 14', mt: 0 })}
       <div class="chips">
        ${[2, 6, 9, 12, 18, 24, 36, 48, 59].map((x) => `<button class="chip" data-act="set" data-path="patient.ageMonths" data-val="${x}">${x} mo</button>`).join('')}
       </div>`;

  const threshold = ageOk && !infant ? `Fast breathing is ${FAST_BREATHING(m)} breaths per minute or more at this age.` : infant ? 'Fast breathing is 60 breaths per minute or more.' : '';

  return `
  <div class="card">
    <h2 class="q">How old is the ${infant ? 'infant' : 'child'}?</h2>
    <p class="help">Age sets the fast-breathing cut-off and the drug doses.</p>
    ${ageBlock}
    ${threshold ? `<p class="help small" style="margin-top:12px">${esc(threshold)}</p>` : ''}
  </div>
  <div class="card tight">
    ${num('patient.weightKg', 'Weight (optional, used for dosing)', { unit: 'kg', step: 0.1, ph: 'e.g. 9.5', mt: 0 })}
    ${num('patient.tempC', 'Temperature (optional)', { unit: '°C', step: 0.1, ph: 'e.g. 38.2', mt: 14 })}
    <p class="help small" style="margin-top:12px">Axillary. Fever is 37.5 °C or above; low body temperature is below 35.5 °C.</p>
    ${weightWarning()}
  </div>`;
}

function stepSafety() {
  const infant = S.route === 'infant';
  return `
  <div class="card">
    <h2 class="q">Safety checks</h2>
    <p class="help">Outside the IMCI chart, but they change what the plan may say. Leave them off if unknown.</p>
    ${toggle('safety.penicillinAllergy', 'Known penicillin allergy', 'Amoxicillin and ampicillin will be withheld')}
    ${infant ? toggle('safety.preterm', 'Preterm (under 37 weeks) or birth weight under 2.5 kg') : ''}
    ${toggle('safety.antipyreticGiven', 'Paracetamol already given in the last 4 hours')}
    ${toggle('safety.vitAWithinMonth', 'Vitamin A given in the past month')}
    ${toggle('safety.mebendazoleWithin6mo', 'Mebendazole given in the past 6 months')}
  </div>`;
}

function stepDanger() {
  const any = anyDangerSigns(S.danger);
  return `
  <div class="card">
    <h2 class="q">Check for general danger signs</h2>
    <p class="help">Ask the mother, then look. Any one sign means urgent referral — finish the assessment quickly.</p>
    ${toggle('danger.unableToDrink', 'Not able to drink or breastfeed')}
    ${toggle('danger.vomitsEverything', 'Vomits everything')}
    ${toggle('danger.convulsions', 'Convulsions during this illness')}
    ${toggle('danger.convulsingNow', 'Convulsing now')}
    ${toggle('danger.lethargic', 'Lethargic or unconscious')}
  </div>
  ${any ? `<div class="banner pink" style="padding:14px 16px"><span class="lbl">General danger sign</span><p style="margin-top:2px">Give pre-referral treatment and refer urgently. Keep assessing — other classifications still apply.</p></div>` : ''}`;
}

function stepCough() {
  const c = S.cough;
  const m = S.patient.ageMonths;
  if (!c.present) return sectionHead('cough.present', 'Does the child have cough or difficult breathing?');
  const threshold = FAST_BREATHING(m);
  const fast = typeof c.breaths === 'number' && c.breaths >= threshold;
  const respSigns = fast || !!c.chestIndrawing;
  return `
  ${sub('Ask and look', `
    ${num('cough.days', 'For how long?', { unit: 'days', min: 0, ph: 'e.g. 3', mt: 0 })}
    ${num('cough.breaths', 'Breaths counted in one minute', { unit: '/min', min: 0, ph: 'e.g. 52', mt: 14, help: `Child must be calm. Fast breathing at this age is ${threshold} or more.` })}
    ${num('cough.spo2', 'Oxygen saturation (if pulse oximeter available)', { unit: '%', min: 50, max: 100, mt: 14 })}
  `)}
  <div class="card">
    <div class="grp" style="font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:700;margin-bottom:4px">Look and listen</div>
    ${toggle('cough.chestIndrawing', 'Chest indrawing')}
    ${toggle('cough.stridor', 'Stridor in a calm child')}
    ${toggle('cough.wheezing', 'Wheezing')}
    ${toggle('cough.recurrentWheeze', 'Recurrent wheeze')}
  </div>
  ${c.wheezing && respSigns ? `
  <div class="card">
    <h2 class="q" style="font-size:18px">Bronchodilator trial</h2>
    <p class="help">Give a rapid-acting inhaled bronchodilator, up to 3 doses 15–20 minutes apart. Recount the breaths and look again.</p>
    ${yesno('cough.wheezePersists', 'Are fast breathing or chest indrawing still present?', { yes: 'Still present', no: 'Resolved' })}
  </div>` : ''}`;
}

function stepDiarrhoea() {
  const d = S.diarrhoea;
  const infant = S.route === 'infant';
  if (!d.present) {
    return sectionHead('diarrhoea.present', 'Does the child have diarrhoea?', infant ? 'Stools that have changed from usual and are many and watery. Frequent semi-solid breastfed stools are not diarrhoea.' : 'Three or more loose or watery stools a day, or blood in the stool.');
  }
  const movementAbnormal = infant && S.severe.movement && S.severe.movement !== 'normal';
  const condition = movementAbnormal ? 'lethargic' : d.condition;
  const severe = [
    condition === 'lethargic',
    d.sunkenEyes,
    !infant && (d.drinking === 'notAble' || d.drinking === 'poorly'),
    d.skinPinch === 'verySlow',
  ].filter(Boolean).length;
  const some = [
    condition === 'restless',
    d.sunkenEyes,
    !infant && d.drinking === 'eagerly',
    d.skinPinch === 'slow',
  ].filter(Boolean).length;
  const dz = severe >= 2 ? 'Severe dehydration' : some >= 2 ? 'Some dehydration' : 'No dehydration';
  const tone = severe >= 2 ? 'pink' : some >= 2 ? 'yellow' : 'green';

  return `
  ${sub('Ask', `
    ${num('diarrhoea.days', 'For how long?', { unit: 'days', min: 0, ph: 'e.g. 2', mt: 0 })}
    <div class="row" style="margin-top:14px"><div style="flex:1">
      <div class="switch" style="border:0;padding:0">
        <p>Blood in the stool</p>
        <button class="tog" data-act="toggle" data-path="diarrhoea.bloodInStool" aria-pressed="${!!d.bloodInStool}" aria-label="Blood in the stool"></button>
      </div>
    </div></div>
  `)}
  <div class="card">
    <div class="grp" style="font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:700;margin-bottom:6px">Look and feel</div>
    ${infant
      ? `${S.severe.movement && S.severe.movement !== 'normal' ? '<p class="help small" style="margin:0 0 8px">Movement only when stimulated or no movement — counted as a severe sign.</p>' : ''}
         ${seg('diarrhoea.condition', 'General condition', [
           { val: 'restless', label: 'Restless, irritable', tone: 'warn' },
           { val: 'normal', label: 'Alert', tone: 'good' },
         ], { mt: 0 })}`
      : seg('diarrhoea.condition', 'General condition', [
          { val: 'lethargic', label: 'Lethargic or unconscious', tone: 'bad' },
          { val: 'restless', label: 'Restless, irritable', tone: 'warn' },
          { val: 'normal', label: 'Alert', tone: 'good' },
        ], { mt: 0 })}
    ${toggle('diarrhoea.sunkenEyes', 'Sunken eyes')}
    ${infant ? '' : seg('diarrhoea.drinking', 'Offer fluid — the child is', [
      { val: 'notAble', label: 'Not able to drink', tone: 'bad' },
      { val: 'poorly', label: 'Drinking poorly', tone: 'warn' },
      { val: 'eagerly', label: 'Drinks eagerly, thirsty', tone: 'warn' },
      { val: 'normal', label: 'Drinking normally', tone: 'good' },
    ])}
    ${seg('diarrhoea.skinPinch', 'Skin pinch goes back', [
      { val: 'verySlow', label: 'Very slowly (> 2 s)', tone: 'bad' },
      { val: 'slow', label: 'Slowly', tone: 'warn' },
      { val: 'normal', label: 'Immediately', tone: 'good' },
    ])}
  </div>
  <div class="card tight" style="display:flex;align-items:center;gap:10px">
    <span class="pill ${tone}" style="margin:0">${dz}</span>
    <span style="font-size:13px;color:var(--muted)">${severe} severe sign${severe === 1 ? '' : 's'} · ${some} some-dehydration sign${some === 1 ? '' : 's'} (2 needed)</span>
  </div>`;
}

function stepFever() {
  const f = S.fever;
  if (!f.present) {
    return `${sectionHead('fever.present', 'Does the child have fever?', 'By history, or feels hot, or temperature 37.5 °C or above.')}
    <div class="card">
      <div class="switch" style="border:0">
        <p>Measles now or within the last 3 months<span class="hint">Generalized rash with cough, runny nose or red eyes</span></p>
        <button class="tog" data-act="toggle" data-path="fever.measlesNow" aria-pressed="${!!f.measlesNow}" aria-label="Measles"></button>
      </div>
    </div>`;
  }
  const risk = f.malariaRisk;
  return `
  ${sub('Fever history', `
    ${num('fever.days', 'For how long?', { unit: 'days', min: 0, ph: 'e.g. 2', mt: 0 })}
    <div class="chips" style="margin-top:12px">
      ${[2, 3, 5, 7, 10].map((x) => `<button class="chip" data-act="set" data-path="fever.days" data-val="${x}">${x} d</button>`).join('')}
    </div>
    ${seg('fever.malariaRisk', 'Malaria risk in this area', [
      { val: 'high', label: 'High' },
      { val: 'low', label: 'Low' },
      { val: 'none', label: 'No risk' },
    ])}
    ${risk && risk !== 'none' ? seg('fever.test', 'Malaria test result', [
      { val: 'positive', label: 'Positive', tone: 'warn' },
      { val: 'negative', label: 'Negative', tone: 'good' },
      { val: 'notDone', label: 'Not done' },
    ]) : ''}
  `)}
  <div class="card">
    ${toggle('fever.stiffNeck', 'Stiff neck')}
    ${toggle('fever.runnyNose', 'Runny nose')}
    ${toggle('fever.otherBacterialCause', 'Other obvious bacterial cause of fever', 'Local tenderness, oral sores, refusing to use a limb, hot tender swelling, red skin or boils, dysuria')}
    ${toggle('fever.measlesNow', 'Measles now or within the last 3 months', 'Generalized rash plus cough, runny nose or red eyes')}
  </div>
  ${f.measlesNow ? `
  <div class="card">
    <div class="grp" style="font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:700;margin-bottom:4px">If measles</div>
    ${toggle('fever.mouthUlcers', 'Mouth ulcers')}
    ${toggle('fever.deepUlcers', 'Ulcers deep and extensive')}
    ${toggle('fever.pusEye', 'Pus draining from the eye')}
    ${toggle('fever.cornealClouding', 'Clouding of the cornea')}
  </div>` : ''}`;
}

function stepEar() {
  const e = S.ear;
  if (!e.present) return sectionHead('ear.present', 'Does the child have an ear problem?');
  return `
  <div class="card">
    ${toggle('ear.pain', 'Ear pain')}
    ${toggle('ear.discharge', 'Pus draining from the ear')}
    ${e.discharge ? num('ear.dischargeDays', 'Discharge for how long?', { unit: 'days', min: 0, ph: 'e.g. 10', mt: 12 }) : ''}
    ${toggle('ear.tenderSwelling', 'Tender swelling behind the ear')}
  </div>`;
}

function stepNutrition() {
  const n = S.nutrition;
  const m = S.patient.ageMonths;
  const muacValid = m >= 6;
  const muac = muacValid && typeof n.muacMm === 'number' ? n.muacMm : null;
  const sam = !!n.oedemaBothFeet || !!n.severeWasting || (muac !== null && muac < 115) || (typeof n.wfhZ === 'number' && n.wfhZ < -3);
  const mam = !sam && ((muac !== null && muac >= 115 && muac < 125) || (typeof n.wfhZ === 'number' && n.wfhZ >= -3 && n.wfhZ < -2));
  const measured = n.oedemaBothFeet || n.severeWasting || muac !== null || typeof n.wfhZ === 'number';
  const label = sam ? 'Severe acute malnutrition' : mam ? 'Moderate acute malnutrition' : measured ? 'No acute malnutrition' : 'Not measured yet';
  const tone = sam ? 'pink' : mam ? 'yellow' : measured ? 'green' : 'yellow';

  return `
  <div class="card">
    <h2 class="q">Check for acute malnutrition</h2>
    <p class="help">Look for oedema of both feet, then measure.</p>
    ${toggle('nutrition.oedemaBothFeet', 'Oedema of both feet')}
    ${toggle('nutrition.severeWasting', 'Visible severe wasting', 'Very thin, ribs and shoulder bones showing, no fat on the buttocks')}
    ${muacValid
      ? `${num('nutrition.muacMm', 'MUAC', { unit: 'mm', min: 60, max: 200, ph: 'e.g. 135', mt: 10 })}
         <div class="chips">
           ${[110, 118, 125, 135].map((x) => `<button class="chip" data-act="set" data-path="nutrition.muacMm" data-val="${x}">${x} mm</button>`).join('')}
         </div>`
      : `<p class="help small" style="margin-top:10px">Under 6 months MUAC is not validated. Judge by oedema, visible severe wasting, and the weight-for-age on the child's card; if in doubt, refer.</p>`}
    ${num('nutrition.wfhZ', 'Weight-for-height / length z-score (optional)', { unit: 'z', step: 0.1, ph: 'e.g. -2.5', mt: 14 })}
  </div>
  ${sam ? `
  <div class="card">
    <div class="grp" style="font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:700;margin-bottom:4px">Severe acute malnutrition — check for complications</div>
    ${toggle('nutrition.medicalComplication', 'Any medical complication')}
    ${m >= 6 ? seg('nutrition.appetite', 'Appetite test (RUTF)', [
      { val: 'pass', label: 'Finishes portion', tone: 'good' },
      { val: 'fail', label: 'Not able to finish', tone: 'bad' },
    ]) : toggle('nutrition.breastfeedingProblem', 'Breastfeeding problem')}
  </div>` : ''}
  <div class="card tight" style="display:flex;align-items:center;gap:10px">
    <span class="pill ${tone}" style="margin:0">${label}</span>
  </div>`;
}

function stepAnaemia() {
  return `
  <div class="card">
    <h2 class="q">Look for palmar pallor</h2>
    <p class="help">Open the child's hand and look at the palm.</p>
    ${seg('anaemia.pallor', '', [
      { val: 'severe', label: 'Severe pallor', tone: 'bad' },
      { val: 'some', label: 'Some pallor', tone: 'warn' },
      { val: 'none', label: 'No pallor', tone: 'good' },
    ], { mt: 0 })}
  </div>`;
}

function hivCard(infant) {
  const h = S.hiv;
  return `
  <div class="card">
    <h2 class="q">HIV status</h2>
    <p class="help">Ask only if the child is not already enrolled in HIV care.</p>
    ${seg('hiv.motherStatus', "Mother's HIV test", [
      { val: 'positive', label: 'Positive' },
      { val: 'negative', label: 'Negative', tone: 'good' },
      { val: 'unknown', label: 'Not done / unknown' },
    ], { mt: 0 })}
    ${seg('hiv.childVirological', "Child's virological test (PCR)", [
      { val: 'positive', label: 'Positive' },
      { val: 'negative', label: 'Negative' },
      { val: 'notDone', label: 'Not done' },
    ])}
    ${seg('hiv.childSerological', "Child's serological (antibody) test", [
      { val: 'positive', label: 'Positive' },
      { val: 'negative', label: 'Negative' },
      { val: 'notDone', label: 'Not done' },
    ])}
  </div>
  ${h.motherStatus === 'positive' ? `
  <div class="card">
    ${toggle('hiv.breastfeedingNow', infant ? 'Breastfeeding now' : 'Breastfeeding now')}
    ${toggle('hiv.breastfeedingAtTest', 'Breastfeeding at the time of the test or 6 weeks before')}
  </div>` : ''}`;
}

const CHILD_VACCINES = ['BCG', 'OPV-0', 'OPV-1', 'OPV-2', 'OPV-3', 'DPT-HepB-Hib 1', 'DPT-HepB-Hib 2', 'DPT-HepB-Hib 3', 'PCV-1', 'PCV-2', 'PCV-3', 'RTV-1', 'RTV-2', 'RTV-3', 'Hep B0', 'Measles 1', 'Measles 2', 'Vitamin A', 'Mebendazole'];
const INFANT_VACCINES = ['BCG', 'OPV-0', 'OPV-1', 'OPV-2', 'DPT-HepB-Hib 1', 'DPT-HepB-Hib 2', 'Hep B0', 'Hep B1', 'Hep B2', 'PCV-1', 'RTV-1', 'Vitamin A to mother'];

function stepImmunisation() {
  const list = S.route === 'infant' ? INFANT_VACCINES : CHILD_VACCINES;
  return `
  <div class="card">
    <h2 class="q">Immunization today</h2>
    <p class="help">Give all missed doses on this visit, unless the child is being referred. Tap what you gave.</p>
    <div class="chips" style="margin-top:4px">
      ${list
        .map((v) => `<button class="chip" data-act="chip" data-val="${esc(v)}" aria-pressed="${S.immunisation.includes(v)}">${esc(v)}</button>`)
        .join('')}
    </div>
  </div>`;
}

/* ---- young infant steps ------------------------------------------- */

function stepSevere() {
  const s = S.severe;
  return `
  <div class="card">
    <h2 class="q">Check very severe disease and local infection</h2>
    <p class="help">Infant must be calm for the breath count.</p>
    ${toggle('severe.notFeedingWell', 'Not feeding well')}
    ${toggle('severe.convulsions', 'Convulsions')}
    ${num('severe.breaths', 'Breaths in one minute', { unit: '/min', min: 0, ph: 'e.g. 62', mt: 10, help: 'Repeat the count if 60 or more. Fast breathing is 60 or more.' })}
    ${toggle('severe.severeChestIndrawing', 'Severe chest indrawing')}
    ${toggle('severe.grunting', 'Grunting')}
    ${toggle('severe.umbilicusRedPus', 'Umbilicus red or draining pus')}
    ${toggle('severe.skinPustules', 'Skin pustules')}
    ${seg('severe.movement', 'Movement', [
      { val: 'normal', label: 'Moves on its own', tone: 'good' },
      { val: 'stimulated', label: 'Only when stimulated', tone: 'bad' },
      { val: 'none', label: 'No movement at all', tone: 'bad' },
    ])}
    <p class="help small" style="margin-top:10px">Fever 37.5 °C or above, or below 35.5 °C, is also a sign of very severe disease — it is taken from the temperature you entered.</p>
  </div>`;
}

function stepJaundice() {
  const j = S.jaundice;
  if (!j.present) return sectionHead('jaundice.present', 'Is there jaundice?', 'Yellow eyes or skin.');
  return `
  <div class="card">
    ${toggle('jaundice.onsetUnder24h', 'Jaundice appeared before 24 hours of age')}
    ${toggle('jaundice.palmsSolesYellow', 'Palms and soles are yellow')}
    <p class="help small" style="margin-top:10px">Palms and soles yellow at any age, or jaundice under 24 hours, is severe jaundice.</p>
  </div>`;
}

function stepFeeding() {
  const f = S.feeding;
  return `
  <div class="card">
    <h2 class="q">Feeding</h2>
    ${toggle('feeding.breastfed', 'Breastfed', 'Ask how many times in 24 hours')}
    ${num('feeding.feedsPerDay', 'Breastfeeds in 24 hours', { unit: '×', min: 0, max: 30, ph: 'e.g. 8', mt: 10 })}
    ${toggle('feeding.notAttached', 'Not well attached to the breast')}
    ${toggle('feeding.notSuckling', 'Not suckling effectively')}
    ${toggle('feeding.otherFoods', 'Receives other foods or drinks')}
    ${toggle('feeding.thrush', 'Thrush (ulcers or white patches in the mouth)')}
    ${toggle('feeding.lowWeight', 'Low weight for age')}
  </div>
  <div class="card tight">
    <p class="help small" style="margin:0">Good attachment: chin touching breast, mouth wide open, lower lip turned outwards, more areola visible above than below.</p>
  </div>`;
}

/* ------------------------------------------------------------------ */
/* Result                                                             */
/* ------------------------------------------------------------------ */

function compute() {
  if (S.route === 'infant') {
    const p = {
      ageMonths: S.patient.ageDays != null ? S.patient.ageDays / 30.44 : 1,
      ageDays: S.patient.ageDays,
      weightKg: S.patient.weightKg,
      tempC: S.patient.tempC,
      severe: { ...S.severe, movementOnlyWhenStimulated: S.severe.movement === 'stimulated', noMovement: S.severe.movement === 'none' },
      jaundice: S.jaundice,
      diarrhoea: {
        ...S.diarrhoea,
        condition: S.severe.movement && S.severe.movement !== 'normal' ? 'lethargic' : S.diarrhoea.condition,
      },
      hiv: S.hiv,
      feeding: S.feeding,
      history: S.safety,
    };
    return classifyYoungInfant(p);
  }
  return classifySickChild({
    ageMonths: S.patient.ageMonths,
    weightKg: S.patient.weightKg,
    tempC: S.patient.tempC,
    danger: S.danger,
    cough: { ...S.cough, wheezeAfterTrial: S.cough.wheezePersists === true ? 'persist' : S.cough.wheezePersists === false ? 'resolved' : 'unknown' },
    diarrhoea: S.diarrhoea,
    fever: S.fever,
    ear: S.ear,
    nutrition: S.nutrition,
    anaemia: S.anaemia,
    hiv: S.hiv,
    history: S.safety,
  });
}

const DOSE_LABELS = {
  age: 'Age band', rowAge: 'Dose band (age)', childAge: "Child's age", kg: 'Weight band', basis: 'Dosed by', tabs: 'Tablet', tablet: 'Tablet', syrup: 'Syrup', tab100: 'Tablet 100 mg', tab500: 'Tablet 500 mg',
  tab250: 'Tablet 250 mg', dose: 'Dose', note: 'Note', volume: 'Volume', amp: 'Ampicillin', gent: 'Gentamicin',
  form: 'Form', amount: 'Amount', freq: 'Frequency', target: 'Target dose', perKg: 'Per kg', warning: 'Check',
  hold: 'Held', given: 'Already given', preterm: 'Preterm / low birth weight',
  altSyrup: 'Same dose, 125 mg/5 ml', allergy: 'Allergy',
  gentNote: 'Gentamicin basis', packets: 'RUTF per day', week: 'Packets per week', al: 'Artemether-lumefantrine',
  ors: 'ORS', conc: 'Syrup concentration', paedTab: 'Paediatric tablet', adultTab: 'Adult tablet', drug: 'Drug',
};

function doseHTML(d) {
  if (!d) return '';
  if (typeof d === 'string') return `<div class="dose">${esc(d)}</div>`;
  const rows = [];
  for (const [k, v] of Object.entries(d)) {
    if (v == null || v === '' || v === '—') continue;
    if (k === 'amox') { rows.push(doseHTML(v).replace('<div class="dose">', '').replace(/<\/div>$/, '')); continue; }
    if (k === 'warning') { rows.push(`<span class="dose-warn"><b>Check:</b> ${esc(v)}</span>`); continue; }
    rows.push(`<span><b>${esc(DOSE_LABELS[k] || k)}:</b> ${esc(v)}${k === 'packets' ? ' packets' : ''}</span>`);
  }
  return rows.length ? `<div class="dose">${rows.join('')}</div>` : '';
}

function findingsRows() {
  const p = S.patient;
  const child = S.route === 'child';
  const rows = [];
  const yes = (v) => (v ? 'yes' : 'no');

  rows.push(['Age', child ? `${p.ageMonths} months` : `${p.ageDays} days${typeof p.ageDays === 'number' && p.ageDays < 7 ? ' (< 1 week)' : ''}`]);
  if (typeof p.weightKg === 'number') rows.push(['Weight', `${p.weightKg} kg`]);
  if (typeof p.tempC === 'number') {
    const t = p.tempC;
    rows.push(['Temperature', `${t} °C${t >= 37.5 ? ' (fever)' : t < 35.5 ? ' (low)' : ''}`]);
  }

  if (child) {
    const dg = Object.entries(S.danger).filter(([, v]) => v === true).map(([k]) => ({
      unableToDrink: 'not able to drink or breastfeed',
      vomitsEverything: 'vomits everything',
      convulsions: 'convulsions during this illness',
      convulsingNow: 'convulsing now',
      lethargic: 'lethargic or unconscious',
    }[k]));
    rows.push(['Danger signs', dg.length ? dg.join('; ') : 'none']);

    const c = S.cough;
    if (c.present) {
      const th = FAST_BREATHING(p.ageMonths);
      const bits = [];
      if (c.days != null) bits.push(`${c.days} days`);
      if (c.breaths != null) bits.push(`RR ${c.breaths}/min (fast ≥ ${th})${c.breaths >= th ? ' — FAST' : ''}`);
      bits.push(`chest indrawing ${yes(c.chestIndrawing)}`);
      bits.push(`stridor ${yes(c.stridor)}`);
      if (c.wheezing) bits.push(`wheeze yes${c.wheezePersists === false ? ' (cleared after bronchodilator)' : ''}`);
      if (c.spo2 != null) bits.push(`SpO₂ ${c.spo2}%`);
      rows.push(['Cough', bits.join('; ')]);
    } else rows.push(['Cough', 'none']);

    const d = S.diarrhoea;
    if (d.present) {
      const bits = [`${d.days ?? '?'} days`, `blood in stool ${yes(d.bloodInStool)}`];
      bits.push(`condition ${d.condition || 'normal'}`, `sunken eyes ${yes(d.sunkenEyes)}`, `drinking ${d.drinking || 'normal'}`, `skin pinch ${d.skinPinch || 'normal'}`);
      rows.push(['Diarrhoea', bits.join('; ')]);
    } else rows.push(['Diarrhoea', 'none']);

    const f = S.fever;
    if (f.present) {
      const bits = [`${f.days ?? '?'} days`];
      if (f.malariaRisk) bits.push(`malaria risk ${f.malariaRisk}`);
      if (f.test && f.test !== 'notDone') bits.push(`test ${f.test}`);
      else if (f.malariaRisk && f.malariaRisk !== 'none') bits.push('no malaria test');
      bits.push(`stiff neck ${yes(f.stiffNeck)}`);
      if (f.measlesNow) bits.push('measles now or in the last 3 months');
      if (f.pusEye) bits.push('pus from the eye');
      if (f.cornealClouding) bits.push('corneal clouding');
      if (f.mouthUlcers) bits.push('mouth ulcers');
      rows.push(['Fever', bits.join('; ')]);
    } else if (f.measlesNow) rows.push(['Fever', 'none; measles now or in the last 3 months']);
    else rows.push(['Fever', 'none']);

    const e = S.ear;
    if (e.present) {
      const bits = [`ear pain ${yes(e.pain)}`, `discharge ${yes(e.discharge)}`];
      if (e.discharge && e.dischargeDays != null) bits.push(`${e.dischargeDays} days`);
      bits.push(`tender swelling behind the ear ${yes(e.tenderSwelling)}`);
      rows.push(['Ear', bits.join('; ')]);
    } else rows.push(['Ear', 'no problem']);

    const n = S.nutrition;
    const nut = [];
    if (n.oedemaBothFeet) nut.push('oedema of both feet');
    if (n.muacMm != null) nut.push(`MUAC ${n.muacMm} mm`);
    if (n.wfhZ != null) nut.push(`WFH/L ${n.wfhZ} z`);
    if (n.appetite) nut.push(`appetite test ${n.appetite === 'pass' ? 'passed' : 'failed'}`);
    rows.push(['Nutrition', nut.length ? nut.join('; ') : 'not measured']);

    rows.push(['Anaemia', `palmar pallor ${S.anaemia.pallor || 'none'}`]);
    rows.push(['HIV', S.hiv.motherStatus === 'unknown' ? 'not tested / unknown' : `mother ${S.hiv.motherStatus}`]);
  } else {
    const s = S.severe;
    const signs = [];
    if (s.notFeedingWell) signs.push('not feeding well');
    if (s.convulsions) signs.push('convulsions');
    if (s.breaths != null) signs.push(`RR ${s.breaths}/min${s.breaths >= 60 ? ' — FAST' : ''}`);
    if (s.severeChestIndrawing) signs.push('severe chest indrawing');
    if (s.grunting) signs.push('grunting');
    if (s.movement === 'stimulated') signs.push('movement only when stimulated');
    if (s.movement === 'none') signs.push('no movement');
    if (s.umbilicusRedPus) signs.push('umbilicus red or pus');
    if (s.skinPustules) signs.push('skin pustules');
    rows.push(['Severe signs', signs.length ? signs.join('; ') : 'none']);

    const j = S.jaundice;
    rows.push(['Jaundice', j.present ? `yes${j.onsetUnder24h ? '; before 24 hours' : ''}${j.palmsSolesYellow ? '; palms and soles yellow' : ''}` : 'no']);

    const d = S.diarrhoea;
    if (d.present) {
      rows.push(['Diarrhoea', `${d.days ?? '?'} days; sunken eyes ${yes(d.sunkenEyes)}; skin pinch ${d.skinPinch || 'normal'}; movement ${S.severe.movement || 'normal'}`]);
    } else rows.push(['Diarrhoea', 'none']);

    const fd = S.feeding;
    const fb = [];
    if (fd.feedsPerDay != null) fb.push(`${fd.feedsPerDay} feeds/24 h`);
    if (fd.notAttached) fb.push('not well attached');
    if (fd.notSuckling) fb.push('not suckling effectively');
    if (fd.otherFoods) fb.push('other foods or drinks');
    if (fd.thrush) fb.push('thrush');
    if (fd.lowWeight) fb.push('low weight for age');
    rows.push(['Feeding', fb.length ? fb.join('; ') : 'breastfeeding well']);
    rows.push(['HIV', S.hiv.motherStatus === 'unknown' ? 'not tested / unknown' : `mother ${S.hiv.motherStatus}`]);
  }

  const sf = Object.entries(S.safety || {}).filter(([, v]) => v === true).map(([k]) => ({
    penicillinAllergy: 'penicillin allergy',
    preterm: 'preterm / birth weight under 2.5 kg',
    antipyreticGiven: 'paracetamol in the last 4 hours',
    vitAWithinMonth: 'vitamin A in the past month',
    mebendazoleWithin6mo: 'mebendazole in the past 6 months',
  }[k]));
  if (sf.length) rows.push(['Safety flags', sf.join('; ')]);

  if (S.immunisation.length) rows.push(['Given today', S.immunisation.join(', ')]);
  return rows;
}

function briefDose(a) {
  const d = a.dose;
  if (!d) return '';
  if (typeof d === 'string') return d;
  if (d.hold) return '';
  if (d.syrup) return `${d.syrup}${d.amount ? ` (${d.amount})` : ''}`;
  if (d.tabs) return d.tabs;
  if (d.tab100) return `${d.tab100} (100 mg)`;
  if (d.dose) return d.dose;
  if (d.volume) return d.volume;
  if (d.al) return d.al;
  if (d.ors) return d.ors;
  if (d.amp) return `${d.amp} ampicillin + ${d.gent} gentamicin`;
  return '';
}

function resultHTML(r) {
  const order = { pink: 0, yellow: 1, green: 2 };
  const list = [...r.classifications].sort((a, b) => order[a.color] - order[b.color]);
  const top = list.find((c) => c.color === 'pink') || list.find((c) => c.color === 'yellow') || list[0];
  const tone = r.urgentReferral ? 'pink' : top && top.color === 'yellow' ? 'yellow' : 'green';
  const headline = r.urgentReferral ? 'Refer urgently' : top && top.color === 'yellow' ? 'Treat now' : 'Home care';
  const subline = top ? top.label : 'No classification';

  const COMPACT = new Set(['no-am', 'no-anaemia', 'no-ear', 'no-jaundice', 'severe-disease-unlikely', 'no-feeding-problem', 'hiv-unlikely']);
  const compact = list.filter((c) => COMPACT.has(c.id));

  const blocks = list
    .filter((c) => !COMPACT.has(c.id) && (c.actions.length || c.color !== 'green'))
    .map((c) => `
      <div class="cls ${c.color}">
        <div class="grp">${esc(c.group)}</div>
        <h3>${esc(c.label)}</h3>
        ${c.actions.length ? `<ol>${c.actions.map((a) => `<li>${esc(a.text)}${doseHTML(a.dose)}</li>`).join('')}</ol>` : '<p class="help small" style="margin:6px 0 0">No specific treatment.</p>'}
        ${c.notes && c.notes.length ? `<div class="footnotes">${c.notes.map((n) => `<p>${esc(n)}</p>`).join('')}</div>` : ''}
      </div>`)
    .join('');

  const infant = r.route === 'infant';
  const returns = infant
    ? ['Breastfeeding poorly', 'Reduced activity', 'Becomes sicker', 'Develops a fever', 'Feels unusually cold', 'Fast breathing', 'Difficult breathing', 'Palms and soles appear yellow']
    : ['Not able to drink or breastfeed', 'Becomes sicker', 'Develops a fever', 'Fast breathing', 'Difficult breathing', 'Blood in stool', 'Drinking poorly'];

  const followUp = r.urgentReferral ? null : r.followUpDays;

  const findings = findingsRows();
  const summary = [
    `IMCI (${infant ? 'young infant' : 'child'}) — ${new Date().toLocaleDateString()}`,
    'FINDINGS',
    ...findings.map(([k, v]) => `  ${k}: ${v}`),
    'CLASSIFICATION',
    ...list.flatMap((c) => [
      `• ${c.label}`,
      ...c.actions.filter((a) => a.id !== 'return1').map((a) => `   - ${a.text}`),
    ]),
    followUp ? `Follow-up: ${followUp} days` : 'Refer urgently.',
  ].join('\n');

  const quick = (top ? top.actions : []).filter((a) => a.id !== 'return1' && !(a.dose && a.dose.hold)).slice(0, 3);

  return `
  <div class="banner ${tone}">
    <span class="lbl">${headline}</span>
    <h2>${esc(subline)}</h2>
    <p>${r.urgentReferral ? 'Give the pre-referral treatments below, then send to hospital.' : followUp ? `Follow-up in ${followUp} day${followUp === 1 ? '' : 's'}.` : 'Complete the treatment below.'}</p>
  </div>
  ${quick.length ? `<div class="card">
    <div class="grp" style="font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:700;margin-bottom:8px">Do now</div>
    <ol class="quick">${quick.map((a) => {
      const b = briefDose(a);
      const short = a.text.split(':')[0];
      return `<li>${esc(short)}${b ? `<b>${esc(b)}</b>` : ''}</li>`;
    }).join('')}</ol>
    <p class="help small" style="margin:10px 0 0">Full plan, footnotes and findings below.</p>
  </div>` : ''}
  <div class="card">${blocks}
    ${compact.length ? `<div style="border-top:1px solid var(--line);margin-top:16px;padding-top:14px">
      <div class="grp" style="font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:700;margin-bottom:8px">Also assessed</div>
      <div class="chips" style="margin-top:0">${compact.map((c) => `<span class="pill green" style="margin:0">${esc(c.label)}</span>`).join('')}</div>
    </div>` : ''}
  </div>
  <div class="card tight">
    <details class="ref" style="border:0;padding:0;margin:0">
      <summary>Assessment findings</summary>
      <div class="body">
        <table class="summ">
          ${findings.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}
        </table>
      </div>
    </details>
  </div>
  <div class="return">
    <h3>Return immediately if</h3>
    <ul>${returns.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
  </div>
  <div class="card tight">
    <p class="help small" style="margin:0 0 10px">Nothing has been saved. Copy the summary into your own record if you need it.</p>
    <div class="choices two">
      <button class="opt center" data-act="copy" data-summary="${esc(summary)}">Copy summary</button>
      <button class="opt center" data-act="reset">New patient</button>
    </div>
  </div>
  <p class="note">WHO IMCI Chart Booklet, March 2014. Decision support only — the clinician remains responsible for the plan.</p>`;
}

/* ------------------------------------------------------------------ */
/* Reference                                                          */
/* ------------------------------------------------------------------ */

function referenceHTML() {
  return `
  <div class="card"><h2 class="q">Quick reference</h2><p class="help">From the WHO IMCI Chart Booklet, March 2014.</p></div>

  <details class="ref" open><summary>Fast breathing</summary><div class="body">
    <ul>
      <li>2 up to 12 months: <b>50 breaths/min or more</b></li>
      <li>12 months up to 5 years: <b>40 or more</b></li>
      <li>Young infant up to 2 months: <b>60 or more</b></li>
    </ul>
    Count for one minute while the child is calm.
  </div></details>

  <details class="ref"><summary>General danger signs (2 mo – 5 y)</summary><div class="body">
    <ul><li>Not able to drink or breastfeed</li><li>Vomits everything</li><li>Convulsions</li><li>Lethargic or unconscious</li><li>Convulsing now</li></ul>
    Any one → VERY SEVERE DISEASE, urgent referral.
  </div></details>

  <details class="ref"><summary>Very severe disease (young infant)</summary><div class="body">
    <ul><li>Not feeding well</li><li>Convulsions</li><li>60 breaths/min or more</li><li>Severe chest indrawing</li><li>Fever 37.5 °C or above, or below 35.5 °C</li><li>Movement only when stimulated, or no movement</li><li>Grunting</li></ul>
  </div></details>

  <details class="ref"><summary>Dehydration — two signs needed</summary><div class="body">
    <b>Severe</b><ul><li>Lethargic or unconscious</li><li>Sunken eyes</li><li>Not able to drink or drinking poorly</li><li>Skin pinch goes back very slowly (&gt; 2 s)</li></ul>
    <b>Some</b><ul><li>Restless, irritable</li><li>Sunken eyes</li><li>Drinks eagerly, thirsty</li><li>Skin pinch goes back slowly</li></ul>
  </div></details>

  <details class="ref"><summary>Plan A — diarrhoea at home</summary><div class="body">
    <ul><li>Extra fluid: 50–100 ml (under 2 y) or 100–200 ml (2 y+) after each loose stool</li><li>Zinc: 1/2 tablet (2–&lt;6 mo) or 1 tablet (6 mo+) daily for 14 days</li><li>Continue feeding</li><li>When to return</li></ul>
  </div></details>

  <details class="ref"><summary>Plan B — some dehydration</summary><div class="body">
    ORS over 4 hours: &lt;6 kg 200–450 ml · 6–&lt;10 kg 450–800 ml · 10–&lt;12 kg 800–960 ml · 12–19 kg 960–1600 ml.
    Reassess after 4 hours. Give zinc. Continue breastfeeding.
  </div></details>

  <details class="ref"><summary>Plan C — severe dehydration</summary><div class="body">
    Ringer's lactate (or normal saline) 100 ml/kg: infants 30 ml/kg in 1 h then 70 ml/kg in 5 h; children 30 ml/kg in 30 min then 70 ml/kg in 2½ h.
    Repeat the first bolus once if the radial pulse is still very weak. Reassess every 1–2 hours.
  </div></details>

  <details class="ref"><summary>Malnutrition</summary><div class="body">
    <ul><li>Oedema of both feet, WFH/L &lt; −3 z, or MUAC &lt; 115 mm → severe acute malnutrition</li><li>WFH/L −3 to −2 z, or MUAC 115–&lt;125 mm → moderate acute malnutrition</li><li>Complicated if danger sign, severe classification, pneumonia with chest indrawing, fails appetite test, or breastfeeding problem</li></ul>
  </div></details>

  <details class="ref"><summary>Vitamin A and mebendazole</summary><div class="body">
    <ul><li>Vitamin A: 100 000 IU at 6–&lt;12 months, 200 000 IU at 1 year and older, every 6 months</li><li>Extra dose for measles or persistent diarrhoea (not if a dose in the past month or on RUTF)</li><li>Mebendazole 500 mg single dose from 1 year, every 6 months</li></ul>
  </div></details>

  <div class="card tight" style="margin-top:16px">
    <button class="btn ghost" data-act="reset">Back to start</button>
  </div>
  <p class="note">Works offline. Add to home screen for one-tap access.</p>`;
}

/* ------------------------------------------------------------------ */
/* Render loop                                                        */
/* ------------------------------------------------------------------ */

function steps() {
  if (S.route === 'child') return CHILD_STEPS;
  if (S.route === 'infant') return INFANT_STEPS;
  return [];
}

function render() {
  const screen = $('#screen');
  const foot = $('#foot');
  const back = $('#back');
  const bar = $('#bar');

  let html = '';
  let title = 'IMCI Guide';
  let kicker = 'IMCI · WHO 2014';
  let showFoot = false;
  let nextLabel = 'Continue';
  let nextDisabled = false;

  if (S.step === 'start') {
    html = stepStart();
    kicker = 'WHO · March 2014';
  } else if (S.step === 'reference') {
    html = referenceHTML();
    title = 'Reference';
  } else if (S.step === 'result') {
    const r = compute();
    html = resultHTML(r);
    title = 'Classification';
  } else {
    title = TITLES[S.step] || '';
    showFoot = true;
    const st = steps();
    const idx = st.indexOf(S.step);
    bar.style.width = `${((idx + 1) / st.length) * 100}%`;

    const map = {
      patient: stepPatient,
      danger: stepDanger,
      cough: stepCough,
      diarrhoea: stepDiarrhoea,
      fever: stepFever,
      ear: stepEar,
      nutrition: stepNutrition,
      anaemia: stepAnaemia,
      hiv: () => hivCard(S.route === 'infant'),
      immunisation: stepImmunisation,
      severe: stepSevere,
      jaundice: stepJaundice,
      feeding: stepFeeding,
      safety: stepSafety,
    };
    html = map[S.step] ? map[S.step]() : '';

    if (S.step === 'fever' && S.fever.present && !S.fever.malariaRisk) nextDisabled = true;
    if (S.step === 'nutrition') {
      const n = S.nutrition;
      const mNow = S.route === 'infant' ? S.patient.ageDays / 30.44 : S.patient.ageMonths;
      const ok = n.oedemaBothFeet || n.severeWasting || typeof n.wfhZ === 'number' || (mNow >= 6 && typeof n.muacMm === 'number');
      nextDisabled = !ok;
    }
    if (S.step === 'patient') {
      const ok = S.route === 'infant' ? S.patient.ageDays != null : S.patient.ageMonths >= 2 && S.patient.ageMonths <= 59;
      nextDisabled = !ok;
    }
    if (S.step === 'immunisation') nextLabel = 'See classification';
  }

  if (!S.route) bar.style.width = '0%';
  if (S.step === 'result') bar.style.width = '100%';

  screen.innerHTML = html;
  $('#title').textContent = title;
  $('#kicker').textContent = kicker;
  back.disabled = S.step === 'start';
  foot.hidden = !showFoot;
  $('#next').textContent = nextLabel;
  $('#next').disabled = nextDisabled;
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function go(step) {
  S.step = step;
  render();
}

function next() {
  const st = steps();
  const i = st.indexOf(S.step);
  if (i === -1) return;
  if (i < st.length - 1) go(st[i + 1]);
}

function back() {
  const st = steps();
  const i = st.indexOf(S.step);
  if (i > 0) go(st[i - 1]);
  else if (i === 0) { S.route = null; go('start'); }
}

function reset() {
  Object.assign(S, {
    route: null, step: 'start',
    patient: { ageMonths: null, ageDays: null, weightKg: null, tempC: null },
    danger: {}, cough: { present: false }, diarrhoea: { present: false }, fever: { present: false },
    ear: { present: false }, nutrition: {}, anaemia: { pallor: 'none' }, hiv: { motherStatus: 'unknown' },
    immunisation: [], safety: {}, severe: {}, jaundice: { present: false }, feeding: {},
  });
  go('start');
}

/* ------------------------------------------------------------------ */
/* Events                                                             */
/* ------------------------------------------------------------------ */

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;

  if (act === 'start') {
    S.route = el.dataset.route;
    S.step = 'patient';
    render();
    return;
  }
  if (act === 'ref') { S.step = 'reference'; render(); return; }
  if (act === 'reset') { reset(); return; }
  if (act === 'copy') {
    try {
      await navigator.clipboard.writeText(el.dataset.summary);
      const old = el.textContent;
      el.textContent = 'Copied ✓';
      setTimeout(() => { el.textContent = old; }, 1500);
    } catch { /* clipboard unavailable */ }
    return;
  }
  if (act === 'set') {
    const path = el.dataset.path;
    let val = el.dataset.val;
    if (val === 'true') val = true;
    else if (val === 'false') val = false;
    else if (val !== '' && !Number.isNaN(Number(val)) && !/^[a-zA-Z]/.test(val)) val = Number(val);
    setPath(path, val);
    render();
    return;
  }
  if (act === 'toggle') {
    const path = el.dataset.path;
    setPath(path, !getPath(path));
    render();
    return;
  }
  if (act === 'chip') {
    const v = el.dataset.val;
    const i = S.immunisation.indexOf(v);
    if (i >= 0) S.immunisation.splice(i, 1);
    else S.immunisation.push(v);
    render();
    return;
  }
});

document.addEventListener('input', (e) => {
  const el = e.target.closest('[data-num]');
  if (!el) return;
  const path = el.dataset.num;
  const raw = el.value.trim();
  setPath(path, raw === '' ? null : Number(raw));
  // Do not re-render on every keystroke; only refresh the Continue state.
  if (S.step === 'patient') {
    const ok = S.route === 'infant' ? S.patient.ageDays != null : S.patient.ageMonths >= 2 && S.patient.ageMonths <= 59;
    $('#next').disabled = !ok;
  }
});

document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-num]');
  if (!el) return;
  render(); // re-render to reveal conditional fields (wheeze trial, etc.)
});

$('#next').addEventListener('click', next);
$('#back').addEventListener('click', back);
$('#home').addEventListener('click', () => {
  if (S.step === 'start') return;
  if (confirm('Start over? The current assessment will be cleared.')) reset();
});

/* Warm the screen */
render();

/* Offline support */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}
