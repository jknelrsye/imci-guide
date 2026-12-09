# IMCI Guide

**Live:** https://jknelrsye.github.io/imci-guide/ · **Source:** https://github.com/jknelrsye/imci-guide

A mobile-first, offline-capable web app that replaces page-flipping through the WHO
**Integrated Management of Childhood Illness — Chart Booklet (March 2014)** with a guided
flow: assess → classify → treat.

No build step, no dependencies, no patient data.

```
node server.js 8099        # http://localhost:8099
npm test                   # 84 accuracy tests against the booklet
npm run verify             # tests + 540 generated invariant cases
```

## What it does

- **Two routes.** Sick child 2 months – 5 years, and sick young infant up to 2 months,
  exactly as the two chart sets are separated in the booklet.
- **Assessment in order.** General danger signs (child) or very severe disease (infant),
  then cough/difficult breathing, diarrhoea, fever, ear problem, malnutrition, anaemia,
  HIV, immunization, feeding.
- **Live classification.** Dehydration and malnutrition update as signs are entered, so the
  health worker sees "2 severe signs" while still examining.
- **Colour-coded result.** Pink = refer urgently, yellow = treat now, green = home care,
  with every matching classification listed together (diarrhoea can produce dehydration,
  persistent diarrhoea and dysentery at once).
- **Doses computed from age and weight** — amoxicillin, ciprofloxacin, paracetamol, zinc,
  ORS Plan A/B/C volumes, vitamin A, iron, RUTF packets, artemether-lumefantrine,
  rectal artesunate, IM ampicillin/gentamicin (child and infant tables), diazepam,
  cotrimoxazole, nevirapine/zidovudine.
- **Management written as the chart writes it**: the treatment column's numbered
  instructions, its conditional lines ("If the child also has another severe
  classification…", "If chest indrawing in an HIV-exposed child…") and its footnotes under
  each block — not a paraphrase.
- **The drug pages are folded into the steps**, so nobody has to flip to them: paracetamol
  "one dose in the clinic now, then every 6 hours until the high fever or ear pain is
  gone" with the 100 mg/500 mg table; artemether-lumefantrine first dose observed for an
  hour, second dose after 8 hours, then twice daily for two days, with food; amoxicillin
  twice daily for 5 days with the syrup concentration; ciprofloxacin 15 mg/kg twice daily
  for 3 days; zinc and iron daily for 14 days; mebendazole 500 mg single dose; the full
  Plan C regimen in the block; ORS teaching and the two take-home packets.
- **Findings travel with the plan.** The result screen carries an "Assessment findings" card
  and the copied summary starts with the findings — age, weight, temperature, danger signs,
  respiratory rate against the age cut-off, hydration signs, malaria risk and test, MUAC,
  pallor, feeding — then the classifications with their instructions, then the follow-up.
  That is the note you paste into the chart, not just a list of drugs.
- **Follow-up interval** is the earliest one among the classifications, with the
  "return immediately" list for the route.
- **Reference tab** with fast-breathing cut-offs, danger signs, dehydration rules,
  Plans A/B/C, malnutrition thresholds, vitamin A and mebendazole.

## Offline

- A service worker caches the whole app (≈60 KB) after the first load.
- Network-first, cache fallback: an update lands on the next load when online, and the app
  still opens with no connection.
- Installable to the home screen (manifest + maskable icons). On Android Chrome the
  install prompt appears after the second visit; on iOS use Share → Add to Home Screen.

**Service workers require a secure context.** `http://localhost` counts as secure; a LAN
address such as `http://192.168.1.15:8099` does **not**, so open the app over HTTPS (tunnel
or hosting) if you want the phone to keep it offline after the tab is closed.

## Designed for the barangay, not the ward

IMCI exists so a nurse or midwife can manage the common childhood illnesses near home. The app
keeps that contract:

- **Only the inputs the chart asks for** — age, weight, temperature, the signs in the chart. No
  z-score, no length board, no pulse oximeter, no laboratory except the malaria RDT the RHU
  already uses.
- **Nothing blocks the worker.** Under 6 months, where MUAC is not valid, malnutrition is judged
  on oedema, visible severe wasting and the weight on the child's card — and the card says to
  refer if in doubt, rather than demanding a measurement the health station does not have.
- **Three lines first.** The result opens with *Do now* — at most three actions with the volume
  to draw up — and keeps the full plan, footnotes and findings one scroll below.
- **The safety checks are optional and default off**, so an ordinary case is not slowed down.

## Safety checks (beyond the chart)

Before the assessment the app asks four things the chart assumes but cannot know:

- **Known penicillin allergy** — amoxicillin is withheld and the card says to use the national
  second-line; ampicillin is flagged as a penicillin in the IM blocks.
- **Paracetamol in the last 4 hours** — the clinic dose is not repeated.
- **Vitamin A in the past month / mebendazole in the past 6 months** — the dose is held.
- **Preterm or birth weight under 2.5 kg** (infant route) — the neonatal gentamicin interval is
  added to the dose card.

These flags are printed in the findings so they travel into the copied note.

## Before clinical use

1. **Prospective validation.** Run 50 consecutive children alongside a senior clinician, keep a
   discrepancy log, and review every disagreement against the booklet. Ten cases per reviewer is
   not enough; the failure modes are in the tails (small infants, odd weights, comorbidity).
2. **Pharmacy reconciliation.** Check each dose against the ampoules and syrups actually on the
   shelf. The gentamicin trap (10 mg/ml paediatric vs 40 mg/ml adult, a fourfold difference
   between the booklet's own child and infant tables) is exactly what this catches.
3. **Local adaptation.** Fill the blanks the chart leaves — first-line antimalarial, cholera
   antibiotic, second-line for pneumonia and dysentery, national SAM protocol — and name them in
   the app.
4. **Governance.** A named clinical owner, a version that is visible on every screen, a change log
   with sign-off, and a training session for the users. The app is decision support for staff
   trained in IMCI; it is not a triage system that can be handed to an untrained user.

## Dosing rules

- **Weight first.** Every drug uses the entered weight when there is one, and the booklet's
  age band only when it is missing. The card shows which basis was used.
- **Right formulation.** Under 12 months nothing is prescribed as a tablet: paracetamol is
  calculated at 15 mg/kg and given as syrup 120 mg/5 ml (so a 4.5 kg infant gets 2.9 ml, not
  "1 tablet"); amoxicillin leads with the syrup volume and lists the tablet only as a
  fallback.
- **The arithmetic is shown** — amount per dose and mg/kg — so an outlier is visible. The
  booklet's fixed 250 mg amoxicillin for a 4.5 kg infant is 56 mg/kg/dose, above the
  40 mg/kg/dose target; the card says so and offers the weight-based volume (3.6 ml twice
  daily).
- **Age and weight must agree with the dose band.** The card names the band it used and the
  child's own age, and says so when they disagree: a 6-month-old recorded at 13.2 kg is
  dosed from the 12-month–3-year row, and the card tells you to re-weigh before prescribing.
- **Impossible weights are questioned**, not used: a weight far outside the range for the
  age (e.g. 13.2 kg at 6 months) raises a warning on the patient screen and on every dose.
- Vitamin A is not quoted from the 6-month table for a younger infant; the card defers to
  the national dose.

## Accuracy

Every rule and dose in `assets/engine.js` was transcribed from the chart booklet pages
cited in the code. Verification is mechanical, not eyeballed:

- `tests/engine.test.js` — 84 assertions, one per rule, each named with its booklet page:
  danger signs, the 50/40/60 breath cut-offs, stridor vs chest indrawing, the wheeze
  bronchodilator trial, two-sign dehydration, persistent diarrhoea and dysentery,
  malaria risk and test branches, every measles branch, mastoiditis/acute/chronic ear,
  SAM/MAM thresholds and the appetite test, anaemia, the four HIV outcomes, young-infant
  severe disease, jaundice, feeding, and dose-table spot checks at band edges.
- `scripts/selfcheck.js` — 540 generated cases sweeping age, danger signs, fast breathing,
  blood in stool, pallor and infant sickness. It asserts structural invariants: colour
  codes valid, no duplicate classifications, every pink classification sets
  `urgentReferral`, follow-up is a positive integer, no inapplicable action survives, every
  dose table answers for every age band, and every precached asset exists on disk.

Both suites are green. Re-run them after any edit — the UI reads the same module the tests
import, so a passing test is the code path the app actually executes.

## Deliberate limits

- This is decision support for a trained health worker, not a diagnosis engine. The
  booklet's charts assume the user has been trained in IMCI.
- National adaptations win. Cholera antibiotics, second-line dysentery drugs, malaria
  first-line, and the HIV/ART regimens are programme-specific; the app names the drug
  class and leaves the local choice to the facility where the booklet leaves it blank.
- Follow-up visits are summarised as an interval plus the "return immediately" list. The
  booklet's per-classification follow-up tables (pp. 30–33) are not yet a separate flow.
- The skin-problem annex and the ART initiation/follow-up recording forms are not
  included.

## Deployment

- **GitHub Pages** serves `main` from the repository root. Open the live URL on a phone,
  *Add to Home Screen*, and it keeps working with no connection. `.nojekyll` is present so
  Pages serves the files as-is; all paths are relative, so the `/imci-guide/` sub-path works.
- **LAN** for testing on the clinic network: `pm2 start ecosystem.config.cjs` →
  `http://<host>:8099`. Plain HTTP on a LAN IP is not a secure context, so the phone can only
  install/keep the app offline from the HTTPS URL.

## Files

```
index.html              app shell
assets/app.css          mobile UI, dark-mode aware
assets/app.js           wizard, result rendering, reference
assets/engine.js        pure classification + dosing (shared with tests)
sw.js                   offline cache
manifest.webmanifest    install metadata
server.js               zero-dependency static server
scripts/selfcheck.js    generated-case invariants
tests/engine.test.js    booklet accuracy tests
```
