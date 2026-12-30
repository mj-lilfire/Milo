// Climber environment and physiology model for Summit 8000.
//
// Source: research_notes/.../physiology_models.md (cited below as "notes §n").
// Every figure in those notes came from search-result extracts and is
// UNVERIFIED AT SOURCE; items the notes mark "[recall, unverified]" or
// "[my calculation]" are weaker still. That status is carried as data in
// TIERS / FLAGS / CONSTANTS and in the `flags` arrays of returned objects.
//
// This module gives population-level expectations and itinerary rule checks.
// It never returns a go/no-go verdict and is not an individual medical
// prediction (notes §8, §9).

// ---------------------------------------------------------------------------
// Evidence status
// ---------------------------------------------------------------------------

export const FLAGS = Object.freeze({
  UNVERIFIED_AT_SOURCE:
    'All constants come from search-result extracts of the cited papers; none was checked against the full text.',
  POPULATION_LEVEL:
    'population-level, not individual: describes groups in published cohorts, not the risk of any named climber.',
  NOT_A_VERDICT:
    'Planning/briefing aid only. Not a go/no-go verdict and not medical advice.',
  WEST_LATITUDE:
    'West model atmosphere is validated near Everest (28 N) in the climbing season only; no validation found for the Karakoram (35-36 N). Prefer live/reanalysis pressure.',
  STANDARD_ATMOSPHERE:
    'ICAO standard atmosphere under-predicts Himalayan pressure (about 236 Torr vs measured 253 Torr on Everest; the 236 figure is recall, unverified). ISA formula constants are textbook values, not from the notes.',
  VO2_LINEAR_EXTRAPOLATED:
    'Linear 8-11 %/1000 m decline is sourced up to roughly 6000 m; above that it is the note author\'s extrapolation (bracketing the measured 20-25 % of sea level on Everest). Individual decline varies with sea-level fitness.',
  ACCLIM_DESIGN_ASSUMPTION:
    'Acclimatisation time constants, the 6000 m ceiling and de-acclimatisation rates are design assumptions (notes give "a few days" / "days-weeks" only); unvalidated above about 5500 m.',
  HB_MASS:
    'Haemoglobin-mass gain: lower bound is the note author\'s 0.3 %/day at or above 5000 m; the upper rate is widened to 0.55 %/day so the range brackets both AltitudeOmics anchors (+3.7 % day 7, +7.6 % day 16 at 5260 m). The upper bound also counts days at 4000-5000 m (Rasmussen 2013: red-cell volume rises after more than about 2 weeks above 4000 m); applying the 5260 m rate there is a design assumption. Nothing is sourced below 4000 m, so no gain is modelled there. No loss rate after descent is sourced: the lower bound tapers to zero and the estimate becomes null after a design-assumption 14 continuous days below 4000 m.',
  DETERIORATION:
    'Thresholds 5500 m / 8000 m are textbook conventions (recall, unverified); no source quantifies deterioration rate vs altitude. Mass-loss range scales one chamber study (Operation Everest II, 6 men, 7.4 +/- 2.2 kg over a 40-day ascent from low altitude, no cold or heavy work). Because that loss accrued over the whole ascent, the upper bound counts all days at or above 4000 m (design assumption) and the lower bound only days above 5500 m. Loss below 4000 m and recovery are not modelled.',
  WMS_RULE:
    'Rule is the WMS guideline as summarised by CDC; the 2024 guideline full text was not opened. It addresses unacclimatised ascent; camps on 8000 m routes are often more than 500 m apart, so breaches are prompts for review, not verdicts.',
  FIRST_NIGHT_UNCHECKED:
    'The first night was not checked against the ascent rules because no origin altitude (startAltM) was given. A fly-in or drive-in arrival above 2750 m may breach the guideline; an empty breach list here is not a clean result.',
  LOW_ALTITUDE_THRESHOLD:
    'The notes do not define "low altitude" for the 2750 m first-night rule; the default threshold is a design assumption and is configurable.',
  AMS_DATA_SCOPE:
    'AMS prevalence anchors are Alpine hut climbers at 2850-4559 m (Maggiorini 1990). No incidence data for 8000 m expeditions was found; trekking/Alpine cohorts are a poor proxy. Outside 2850-4559 m no prevalence is returned; nearestAnchor is a reference to the closest sourced point, not an estimate or a bound for the queried altitude.',
  HAPE_HACE_DATA_SCOPE:
    'HAPE/HACE figures apply to 4500-5500 m with unknown HAPE history. The condition attached to the higher (6 %/15 %) figures was truncated in the extract (believed: altitude reached in 1-2 days; recall, unverified). Nothing is sourced below 4500 m or above 5500 m, so no incidence is returned there; nearestAnchor is a reference only. The combined HACE/HAPE 0.1-4 % review figure has no altitude range stated in the source.',
  NO_HEADACHE_GATE:
    'High on Everest the dangerous prodrome recorded in non-survivors was profound fatigue, cognitive change and ataxia, not headache (Firth 2008); do not gate cerebral risk on headache.',
  OXYGEN_LARGEST_UNRESOLVED:
    'LARGEST UNRESOLVED PARAMETER: how regulator litres translate to lung conditions. The note author\'s formula expands flow to BTPS (larger benefit); a published model (J Travel Med 2020) appears to treat flow volumetrically at ambient conditions (smaller benefit). The range spans both; neither is validated against field SpO2.',
  OXYGEN_MASK_EFFICIENCY:
    'Mask delivery efficiency is not measured: the note author gives about 0.5 for a simple mask without reservoir and 0.9+ for a good reservoir mask. Unless a value is passed, the range runs from a perfect mask (1.0, low end) to a simple mask (0.5, high end).',
  OXYGEN_VENTILATION:
    'Minute ventilation defaults (40/100/150 L/min) are the J Travel Med model\'s assumptions near Everest\'s summit; they are not measured values and will differ lower down and between climbers.',
  BOTTLE_IDEAL:
    'Bottle endurance is ideal arithmetic; a 5-10 % reserve/non-ideal factor (note author\'s suggestion) is applied to the low/high range. Cold, leaks and regulator faults are not modelled.',
  WIND_CHILL_VALIDITY:
    'Wind-chill index is defined for a walking adult\'s bare face in shade at sea level, wind at 10 m. At 8000 m thinner air reduces convective loss, so the sea-level formula overstates heat loss; treat as indicative. The altitude-adjusted Moore & Semple equations were not extracted. The low-wind cut-off (4.8 km/h) and 10 C upper limit are the index\'s usual published limits, not taken from the notes.',
  FROSTBITE_BANDS:
    'Frostbite-time bands are anchored on four quoted points only (-28 C: under 30 min; Everest season mean -45 C: about 7 min; mid-winter -65 C: under 1 min) mixing sea-level guidance with altitude-adjusted Everest values. Exposed facial skin only; hypoxia-cold interaction is not quantified in any source. Above a wind chill of 0 C no time is returned (skin does not freeze above freezing; that cut-off is physical reasoning, not from the notes). Between 0 and -28 C the only statement is "not under 30 minutes".',
});

// tier 1 = validated relationship, tier 2 = calibratable to published group
// data, tier 3 = design assumption (report "Physiology models hold to about
// 5,500 m"; notes §9 grades A/B/C).
export const TIERS = Object.freeze({
  barometricPressureTorr: { tier: 1, basis: 'West 1999 model atmosphere; matches 1981/1997 Everest summit readings within about 1 Torr', verified: false, flags: ['WEST_LATITUDE'] },
  pressureFromHpa: { tier: 1, basis: 'unit conversion', verified: true, flags: [] },
  inspiredPO2Torr: { tier: 1, basis: 'PIO2 = FIO2 x (PB - 47); summit 43 Torr (West & Wagner)', verified: false, flags: [] },
  equivalentAltitudeM: { tier: 1, basis: 'algebraic inverse of West equation', verified: false, flags: ['WEST_LATITUDE'] },
  vo2maxFraction: { tier: 1, basis: '8-11 %/1000 m decline above about 1500 m (review PMC3654241); tier 3 above about 6000 m', verified: false, flags: ['VO2_LINEAR_EXTRAPOLATED'] },
  step: { tier: 3, basis: 'two-state structure from notes §2 inference; time constants are design assumptions', verified: false, flags: ['ACCLIM_DESIGN_ASSUMPTION', 'HB_MASS', 'DETERIORATION'] },
  acclimatisationSummary: { tier: 3, basis: 'derived from step(); Hb mass and mass loss calibratable (tier 2) to AltitudeOmics / Operation Everest II', verified: false, flags: ['ACCLIM_DESIGN_ASSUMPTION', 'HB_MASS', 'DETERIORATION'] },
  checkAscentProfile: { tier: 1, basis: 'WMS ascent rule as summarised by CDC; rest-day rule Bartsch & Swenson 2013; 400 m/day marker Richalet 2012', verified: false, flags: ['WMS_RULE', 'LOW_ALTITUDE_THRESHOLD', 'FIRST_NIGHT_UNCHECKED'] },
  amsRiskBand: { tier: 2, basis: 'Maggiorini 1990 prevalence ladder 9/13/34/53 %', verified: false, flags: ['AMS_DATA_SCOPE', 'POPULATION_LEVEL'] },
  hapeIndicator: { tier: 2, basis: 'Bartsch & Swenson 2013 incidence figures', verified: false, flags: ['HAPE_HACE_DATA_SCOPE', 'POPULATION_LEVEL'] },
  haceIndicator: { tier: 2, basis: 'combined HACE/HAPE 0.1-4 % from review literature; HACE-specific figure is recall only', verified: false, flags: ['HAPE_HACE_DATA_SCOPE', 'NO_HEADACHE_GATE', 'POPULATION_LEVEL'] },
  bottleDurationHours: { tier: 1, basis: 'arithmetic on manufacturer capacity (Summit Oxygen 4 L / 300 bar / 1200 L)', verified: false, flags: ['BOTTLE_IDEAL'] },
  effectiveAltitudeOnOxygen: { tier: 3, basis: 'note author\'s mixing formula vs J Travel Med 2020 model; no field measurements', verified: false, flags: ['OXYGEN_LARGEST_UNRESOLVED', 'OXYGEN_MASK_EFFICIENCY', 'OXYGEN_VENTILATION'] },
  windChillC: { tier: 1, basis: '2001 JAG/TI (NWS / Environment Canada) index; tier 2 at altitude', verified: false, flags: ['WIND_CHILL_VALIDITY'] },
  frostbiteTimeBand: { tier: 2, basis: 'Canadian guidance and Moore & Semple Everest values as quoted in reviews', verified: false, flags: ['FROSTBITE_BANDS'] },
});

// ---------------------------------------------------------------------------
// Constants (each with its note section)
// ---------------------------------------------------------------------------

export const CONSTANTS = Object.freeze({
  // notes §1: PB(Torr) = exp(A - B h - C h^2), h in km (West 1999)
  WEST_A: 6.63268,
  WEST_B: 0.1112,
  WEST_C: 0.00149,
  WATER_VAPOUR_TORR: 47, // notes §1: saturated water vapour at 37 C
  FIO2_AIR: 0.2093, // notes §1
  HPA_PER_TORR: 1013.25 / 760,
  // notes §3: decline starts ~1500-1600 m, 8-11 % per 1000 m; 0.10 is the note author's central value
  VO2_ONSET_M: 1500,
  VO2_DECLINE_PER_KM: Object.freeze({ low: 0.08, mid: 0.10, high: 0.11 }),
  VO2_SOURCED_CEILING_M: 6000,
  // notes §2 inference ("a few days"; recall 4-10 days) - design assumption
  VENT_RISE_TAU_DAYS: Object.freeze({ fast: 3, mid: 5, slow: 10 }),
  // notes §2 inference ("days-weeks") - design assumption
  VENT_DECAY_TAU_DAYS: Object.freeze({ fast: 7, mid: 14, slow: 21 }),
  // notes §2 gaps (recall): full acclimatisation is never completed above ~6000 m
  VENT_CEILING_M: 6000,
  // notes §2 inference from AltitudeOmics: 0.3-0.5 %/day over first 2-3 weeks at >= 5000 m.
  // high is widened from 0.5 to 0.55 so day 7 brackets the measured +3.7 % (3.7 / 7 = 0.53).
  HB_ONSET_M: 5000,
  HB_GAIN_PCT_PER_DAY: Object.freeze({ low: 0.3, high: 0.55 }),
  HB_GAIN_DAYS_CAP: Object.freeze({ low: 14, high: 21 }),
  // notes §2 (Rasmussen 2013): red-cell volume expands with more than ~2 weeks above 4000 m.
  // Used as the lowest altitude at which the upper bounds of Hb gain and mass loss accrue.
  EXPOSURE_ONSET_M: 4000,
  // NOT in notes - design assumption: continuous days below EXPOSURE_ONSET_M after which Hb gain is no longer estimated
  HB_UNMODELLED_AFTER_LOW_DAYS: 14,
  // notes §3 (recall, unverified conventions)
  DETERIORATION_M: 5500,
  DEATH_ZONE_M: 8000,
  // notes §3: Operation Everest II 7.4 +/- 2.2 kg in 40 days
  OEII_MASS_LOSS_KG_PER_DAY: Object.freeze({ low: (7.4 - 2.2) / 40, high: (7.4 + 2.2) / 40 }),
  // notes §4: WMS via CDC
  WMS_FIRST_NIGHT_MAX_M: 2750,
  WMS_RULE_ABOVE_M: 3000,
  WMS_MAX_GAIN_M: 500,
  REST_DAY_EVERY_NIGHTS: 4, // notes §4: rest day every 3-4 days (Bartsch & Swenson)
  RICHALET_GAIN_M: 400, // notes §4: ascent > 400 m/day predictor
  LOW_ALTITUDE_DEFAULT_M: 1500, // NOT in notes - design assumption
  // notes §5 (J Travel Med 2020 model assumptions near the summit)
  VE_LPM: Object.freeze({ rest: 40, sleep: 40, climbing: 100, max: 150 }),
  // notes §5 inference: eta about 0.5 simple mask, approaching 0.9+ with a reservoir; 1 is the ideal limit
  MASK_EFFICIENCY: Object.freeze({ low: 0.5, high: 1 }),
  BOTTLE_RESERVE_FRACTION: Object.freeze({ low: 0.05, high: 0.10 }), // notes §5 inference
  WIND_CHILL_MIN_WIND_KMH: 4.8, // not in notes - index's usual lower limit
  WIND_CHILL_MAX_TEMP_C: 10, // not in notes - index's usual upper limit
  FROSTBITE_MAX_WIND_CHILL_C: 0, // not in notes - skin does not freeze above freezing
});

// notes §4: Maggiorini et al. 1990, Swiss Alpine huts
export const AMS_PREVALENCE_ANCHORS = Object.freeze([
  Object.freeze({ altM: 2850, prevalencePct: 9 }),
  Object.freeze({ altM: 3050, prevalencePct: 13 }),
  Object.freeze({ altM: 3650, prevalencePct: 34 }),
  Object.freeze({ altM: 4559, prevalencePct: 53 }),
]);

// notes §5. Summit Oxygen figures are a manufacturer spec seen via search
// extract; Poisk figures are recall only.
export const BOTTLES = Object.freeze({
  'summit-oxygen-4l': Object.freeze({
    name: 'Summit Oxygen 4 L / 300 bar', litres: 1200, waterCapacityL: 4, pressureBar: 300,
    massFullKg: 3.89, massEmptyKg: 2.29, verified: false, status: 'manufacturer spec via search extract',
  }),
  'poisk-3l': Object.freeze({
    name: 'Poisk 3 L', litres: null, litresRange: Object.freeze({ min: 720, max: 900 }),
    massFullKgRange: Object.freeze({ min: 2.6, max: 2.8 }), verified: false, status: 'recall, unverified',
  }),
  'poisk-4l': Object.freeze({
    name: 'Poisk 4 L', litres: null, litresRange: Object.freeze({ min: 1000, max: 1200 }),
    massFullKgRange: Object.freeze({ min: 3.4, max: 3.6 }), verified: false, status: 'recall, unverified',
  }),
});

// Anchor values the tests and any back-test can use (notes §1, §3, §5, §7).
export const ANCHORS = Object.freeze({
  everestSummitPressureTorr: Object.freeze({ value: 253, source: 'AMREE 1981 direct reading (West 1999)', verified: false }),
  everestSummitPIO2Torr: Object.freeze({ value: 43, source: 'West & Wagner', verified: false }),
  grocott8400PressureTorr: Object.freeze({ value: 272, source: 'Grocott 2009', verified: false }),
  everestSummitVo2Fraction: Object.freeze({ low: 0.20, high: 0.25, source: 'Ferretti 2024 as quoted', verified: false }),
  everestSeasonWindChillC: Object.freeze({ value: -45, frostbiteMin: 7, source: 'Moore & Semple 2011 as quoted in Frontiers 2021', verified: false }),
  noO2SummitPressureHpa: Object.freeze({ observedMin: 329, observedMax: 340, estimatedLimit: 302, source: 'Matthews 2020', verified: false }),
});

const DAY_H = 24;

function num(v, name) {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new RangeError(`${name} must be a finite number`);
  return v;
}
function nonNeg(v, name) {
  if (num(v, name) < 0) throw new RangeError(`${name} must be >= 0`);
  return v;
}
const flagText = (...keys) => keys.map((k) => FLAGS[k]);

// ---------------------------------------------------------------------------
// Pressure and inspired oxygen
// ---------------------------------------------------------------------------

export function torrToHpa(torr) { return num(torr, 'torr') * CONSTANTS.HPA_PER_TORR; }
export function hpaToTorr(hpa) { return num(hpa, 'hpa') / CONSTANTS.HPA_PER_TORR; }
// Live / reanalysis pressure (hPa) -> Torr, to replace the model atmosphere.
export const pressureFromHpa = hpaToTorr;

export function barometricPressureTorr(altM, { model = 'west' } = {}) {
  const h = num(altM, 'altM') / 1000;
  if (model === 'west') {
    return Math.exp(CONSTANTS.WEST_A - CONSTANTS.WEST_B * h - CONSTANTS.WEST_C * h * h);
  }
  if (model === 'standard') {
    // ICAO troposphere (to 11 km). Comparison only: see FLAGS.STANDARD_ATMOSPHERE.
    if (altM > 11000) throw new RangeError('standard model implemented to 11000 m only');
    return 760 * Math.pow(1 - 2.25577e-5 * altM, 5.25588);
  }
  throw new RangeError(`unknown pressure model "${model}"`);
}

export function inspiredPO2Torr(pressureTorr, fio2 = CONSTANTS.FIO2_AIR) {
  num(pressureTorr, 'pressureTorr');
  if (num(fio2, 'fio2') < 0 || fio2 > 1) throw new RangeError('fio2 must be within 0..1');
  return Math.max(0, fio2 * (pressureTorr - CONSTANTS.WATER_VAPOUR_TORR));
}

// Inverse of West's equation (notes §1 inference): the altitude at which the
// model atmosphere has this pressure. Negative when pressure exceeds 760 Torr.
export function equivalentAltitudeM(pressureTorr) {
  if (num(pressureTorr, 'pressureTorr') <= 0) throw new RangeError('pressureTorr must be > 0');
  const { WEST_A: A, WEST_B: B, WEST_C: C } = CONSTANTS;
  const disc = B * B + 4 * C * (A - Math.log(pressureTorr));
  if (disc < 0) throw new RangeError('pressure outside the invertible range of the West model');
  return ((-B + Math.sqrt(disc)) / (2 * C)) * 1000;
}

// How much higher (+) or lower (-) the mountain "feels" than its true height
// for a measured/forecast pressure at the climber's position.
export function apparentAltitudeShiftM(altM, pressureTorr) {
  return equivalentAltitudeM(pressureTorr) - num(altM, 'altM');
}

// ---------------------------------------------------------------------------
// VO2max
// ---------------------------------------------------------------------------

// Fraction of sea-level VO2max. low = steepest sourced decline (11 %/km),
// high = shallowest (8 %/km), mid = note author's 10 %/km.
export function vo2maxFraction(altM) {
  const km = Math.max(0, (num(altM, 'altM') - CONSTANTS.VO2_ONSET_M) / 1000);
  const k = CONSTANTS.VO2_DECLINE_PER_KM;
  const f = (rate) => Math.max(0, 1 - rate * km);
  const extrapolated = altM > CONSTANTS.VO2_SOURCED_CEILING_M;
  return {
    low: f(k.high), mid: f(k.mid), high: f(k.low),
    extrapolated, tier: extrapolated ? 3 : 1, verified: false,
    flags: flagText('VO2_LINEAR_EXTRAPOLATED', 'POPULATION_LEVEL'),
  };
}

// Same, driven by actual pressure so weather swings show up (notes §3: "make
// VO2max a function of PIO2 rather than altitude").
export function vo2maxFractionFromPressure(pressureTorr) {
  return vo2maxFraction(Math.max(0, equivalentAltitudeM(pressureTorr)));
}

// ---------------------------------------------------------------------------
// Acclimatisation state
// ---------------------------------------------------------------------------

export function createAcclimatisationState({ residenceAltM = 0 } = {}) {
  nonNeg(residenceAltM, 'residenceAltM');
  const a = Math.min(residenceAltM, CONSTANTS.VENT_CEILING_M);
  return {
    // Altitude to which ventilation is acclimatised, as three tracks
    // (slow / central / fast responder assumptions), metres.
    ventAcclimAltM: { low: a, mid: a, high: a },
    totalHours: 0,
    hoursAtOrAbove4000: 0,
    continuousHoursBelow4000: 0,
    hoursAtOrAbove5000: 0,
    hoursAbove5500: 0,
    hoursAbove8000: 0,
    continuousHoursAbove5500: 0,
    continuousHoursAbove8000: 0,
    sleepHours: 0,
    lastSleepAltM: null,
    maxSleepAltM: null,
    currentAltM: residenceAltM,
  };
}

function approach(current, target, hours, riseTauDays, decayTauDays) {
  const tau = (target >= current ? riseTauDays : decayTauDays) * DAY_H;
  return target + (current - target) * Math.exp(-hours / tau);
}

// Advance the state by `hours` spent at `altM`. Pure: returns a new state.
// Exact exponential update, so step(a) then step(b) at one altitude equals step(a+b).
export function step(state, { altM, hours, sleeping = false }) {
  num(altM, 'altM');
  nonNeg(hours, 'hours');
  const C = CONSTANTS;
  const target = Math.min(Math.max(altM, 0), C.VENT_CEILING_M);
  const v = state.ventAcclimAltM;
  const above55 = altM > C.DETERIORATION_M;
  const above80 = altM > C.DEATH_ZONE_M;
  return {
    ventAcclimAltM: {
      low: approach(v.low, target, hours, C.VENT_RISE_TAU_DAYS.slow, C.VENT_DECAY_TAU_DAYS.fast),
      mid: approach(v.mid, target, hours, C.VENT_RISE_TAU_DAYS.mid, C.VENT_DECAY_TAU_DAYS.mid),
      high: approach(v.high, target, hours, C.VENT_RISE_TAU_DAYS.fast, C.VENT_DECAY_TAU_DAYS.slow),
    },
    totalHours: state.totalHours + hours,
    hoursAtOrAbove4000: (state.hoursAtOrAbove4000 ?? 0) + (altM >= C.EXPOSURE_ONSET_M ? hours : 0),
    // A zero-hour step must not reset the run.
    continuousHoursBelow4000: altM >= C.EXPOSURE_ONSET_M
      ? (hours > 0 ? 0 : state.continuousHoursBelow4000 ?? 0)
      : (state.continuousHoursBelow4000 ?? 0) + hours,
    hoursAtOrAbove5000: state.hoursAtOrAbove5000 + (altM >= C.HB_ONSET_M ? hours : 0),
    hoursAbove5500: state.hoursAbove5500 + (above55 ? hours : 0),
    hoursAbove8000: state.hoursAbove8000 + (above80 ? hours : 0),
    continuousHoursAbove5500: above55 ? state.continuousHoursAbove5500 + hours : 0,
    continuousHoursAbove8000: above80 ? state.continuousHoursAbove8000 + hours : 0,
    sleepHours: state.sleepHours + (sleeping ? hours : 0),
    lastSleepAltM: sleeping && hours > 0 ? altM : state.lastSleepAltM,
    maxSleepAltM: sleeping && hours > 0 ? Math.max(state.maxSleepAltM ?? -Infinity, altM) : state.maxSleepAltM,
    currentAltM: altM,
  };
}

// Readable ranges derived from a state. Everything here is an estimate.
export function acclimatisationSummary(state) {
  const C = CONSTANTS;
  const hbDays = state.hoursAtOrAbove5000 / DAY_H;
  const detDays = state.hoursAbove5500 / DAY_H;
  const exposureDays = Math.max(state.hoursAtOrAbove4000 ?? 0, state.hoursAtOrAbove5000) / DAY_H;
  const lowDays = (state.continuousHoursBelow4000 ?? 0) / DAY_H;
  const v = state.ventAcclimAltM;
  // Hb mass (notes §2). low: sourced rate, days at >= 5000 m, tapered to zero while low (no loss rate
  // is sourced, so retained gain cannot be asserted). high: widened rate, days at >= 4000 m, held while
  // low. After a long spell low the estimate is withdrawn rather than left standing.
  let hbMassGainPct;
  let hbMassGainStatus;
  if (exposureDays > 0 && lowDays > C.HB_UNMODELLED_AFTER_LOW_DAYS) {
    hbMassGainPct = null;
    hbMassGainStatus = 'not-estimated-after-prolonged-time-low';
  } else {
    const retained = exposureDays > 0 ? Math.max(0, 1 - lowDays / C.HB_UNMODELLED_AFTER_LOW_DAYS) : 1;
    hbMassGainPct = {
      low: C.HB_GAIN_PCT_PER_DAY.low * Math.min(hbDays, C.HB_GAIN_DAYS_CAP.low) * retained,
      high: C.HB_GAIN_PCT_PER_DAY.high * Math.min(exposureDays, C.HB_GAIN_DAYS_CAP.high),
    };
    hbMassGainStatus = exposureDays === 0 ? 'no-exposure-at-or-above-4000m'
      : lowDays > 0 ? 'decaying-loss-rate-not-sourced' : 'accruing';
  }
  return {
    acclimatisedAltM: { low: v.low, mid: v.mid, high: v.high },
    // How far the climber currently sits above their acclimatised altitude.
    altitudeDeficitM: {
      low: Math.max(0, state.currentAltM - v.high),
      high: Math.max(0, state.currentAltM - v.low),
    },
    hbMassGainPct,
    hbMassGainStatus,
    deterioration: {
      daysAbove5500: detDays,
      hoursAbove8000: state.hoursAbove8000,
      continuousHoursAbove8000: state.continuousHoursAbove8000,
      daysAtOrAbove4000: exposureDays,
      band: state.hoursAbove8000 > 0 ? 'above-8000m-exposure' : detDays > 0 ? 'accruing-above-5500m' : 'none',
      // OEII loss accrued over the whole chamber ascent, so the upper bound runs from 4000 m (see FLAGS.DETERIORATION).
      bodyMassLossKg: {
        low: C.OEII_MASS_LOSS_KG_PER_DAY.low * detDays,
        high: C.OEII_MASS_LOSS_KG_PER_DAY.high * exposureDays,
      },
      recoveryModelled: false,
    },
    tier: 3, verified: false,
    flags: flagText('ACCLIM_DESIGN_ASSUMPTION', 'HB_MASS', 'DETERIORATION', 'POPULATION_LEVEL', 'NOT_A_VERDICT'),
  };
}

// ---------------------------------------------------------------------------
// Ascent-profile check (WMS rule as summarised by CDC, notes §4)
// ---------------------------------------------------------------------------

// nights: sleeping altitudes in order, as numbers or { altM }.
// startAltM: where the climber slept the night before nights[0] (home / residence altitude). It is
// treated as that previous night, so a fly-in first night is checked. Without it the first night
// cannot be checked and is listed in `unchecked` when it is high enough for a rule to apply.
// Returns per-night breaches for review; it does not judge the itinerary.
export function checkAscentProfile(nights, { lowAltitudeM = CONSTANTS.LOW_ALTITUDE_DEFAULT_M, startAltM = null } = {}) {
  if (!Array.isArray(nights)) throw new TypeError('nights must be an array');
  const C = CONSTANTS;
  // null: no height is given for that sleeping place. Nothing is assumed for it.
  const alts = nights.map((n, i) => {
    const v = n !== null && typeof n === 'object' ? n.altM : n;
    return v === null ? null : num(v, `nights[${i}].altM`);
  });
  const hasStart = startAltM !== null && startAltM !== undefined;
  if (hasStart) num(startAltM, 'startAltM');
  const perNight = [];
  const breaches = [];
  const unchecked = [];
  if (!hasStart && alts.length && alts[0] !== null && alts[0] > C.WMS_FIRST_NIGHT_MAX_M) {
    unchecked.push({
      index: 0, altM: alts[0],
      rules: alts[0] > C.WMS_RULE_ABOVE_M
        ? ['low-to-above-2750-in-one-day', 'gain-over-500-above-3000'] : ['low-to-above-2750-in-one-day'],
      reason: 'first night not checked: origin altitude unknown (pass startAltM)',
    });
  }
  let maxPrior = hasStart ? startAltM : -Infinity;
  // Nights of gain in a row: the fewest and the most it can be. They differ only after a night without a height.
  let runMin = 0;
  let runMax = 0;
  let gainAbove3000 = 0;
  let nightsAbove3000 = 0;
  let unknownBefore = false;

  alts.forEach((altM, index) => {
    if (altM === null) {
      unchecked.push({
        index, altM: null, rules: ['low-to-above-2750-in-one-day', 'gain-over-500-above-3000', 'gain-over-400-risk-marker', 'no-rest-day-in-4-nights'],
        reason: 'this night cannot be judged: no height is given for the sleeping place',
      });
      perNight.push({ index, altM: null, gainM: null, reascent: null, rules: [] });
      runMin = 0;
      runMax += 1;
      unknownBefore = true;
      return;
    }
    const prev = index > 0 ? alts[index - 1] : hasStart ? startAltM : null;
    const gainM = prev === null ? null : altM - prev;
    const afterUnknown = index > 0 && prev === null;
    const rules = [];
    // Has already slept this high earlier in the profile; null when an earlier night has no height and could settle it.
    const reascent = altM <= maxPrior ? true : unknownBefore ? null : false;
    const add = (rule, detail) => { rules.push(rule); breaches.push({ index, altM, gainM, rule, reascent, detail }); };

    if (prev !== null && prev < lowAltitudeM && altM > C.WMS_FIRST_NIGHT_MAX_M) {
      add('low-to-above-2750-in-one-day',
        `Sleeping at ${altM} m the night after ${prev} m${index === 0 ? ' (origin altitude)' : ''}: guideline advises against going from low altitude to above ${C.WMS_FIRST_NIGHT_MAX_M} m in one day.`);
    }
    const open = afterUnknown && altM > C.WMS_FIRST_NIGHT_MAX_M ? ['low-to-above-2750-in-one-day'] : [];
    if (altM > C.WMS_RULE_ABOVE_M) {
      nightsAbove3000 += 1;
      if (gainM !== null && gainM > 0) gainAbove3000 += gainM;
      if (gainM !== null && gainM > C.WMS_MAX_GAIN_M) {
        add('gain-over-500-above-3000',
          `Sleeping altitude up ${gainM} m to ${altM} m; guideline limit is ${C.WMS_MAX_GAIN_M} m per night above ${C.WMS_RULE_ABOVE_M} m.` +
          (reascent ? ' Re-ascent to an altitude already slept at earlier in this profile.' : ''));
      } else if (gainM !== null && gainM > C.RICHALET_GAIN_M) {
        add('gain-over-400-risk-marker',
          `Sleeping altitude up ${gainM} m: above the ${C.RICHALET_GAIN_M} m/day threshold reported as a predictor of severe altitude illness (Richalet 2012). Within the WMS limit.`);
      }
      if (afterUnknown) open.push('gain-over-500-above-3000', 'gain-over-400-risk-marker');
      const up = gainM !== null && gainM > 0;
      runMin = up ? runMin + 1 : 0;
      runMax = up || afterUnknown ? runMax + 1 : 0;
      if (runMin > C.REST_DAY_EVERY_NIGHTS) {
        add('no-rest-day-in-4-nights',
          `${runMin} consecutive nights of gain above ${C.WMS_RULE_ABOVE_M} m; guidance is a rest day every 3-4 days.`);
      } else if (runMax > C.REST_DAY_EVERY_NIGHTS) open.push('no-rest-day-in-4-nights');
    } else {
      runMin = 0;
      runMax = 0;
    }
    if (open.length) {
      unchecked.push({
        index, altM, rules: open,
        reason: afterUnknown ? 'the gain this night cannot be judged: no height is given for the sleeping place of the night before'
          : 'the rest-day rule cannot be judged this night: no height is given for an earlier sleeping place',
      });
    }
    perNight.push({ index, altM, gainM, reascent, rules });
    maxPrior = Math.max(maxPrior, altM);
  });

  const wmsRules = new Set(['low-to-above-2750-in-one-day', 'gain-over-500-above-3000', 'no-rest-day-in-4-nights']);
  return {
    nights: perNight,
    breaches,
    // Nights a rule could not be evaluated for. Non-empty means "no breaches" is not a clean result.
    unchecked,
    firstNightChecked: alts.length === 0 ? null : !unchecked.some((u) => u.index === 0),
    startAltM: hasStart ? startAltM : null,
    wmsBreachCount: breaches.filter((b) => wmsRules.has(b.rule)).length,
    // Mean positive gain per night spent above 3000 m (the rule is sometimes applied as a trip average).
    averageGainPerNightAbove3000M: nightsAbove3000 && !unknownBefore ? gainAbove3000 / nightsAbove3000 : null,
    lowAltitudeM,
    tier: 1, verified: false,
    flags: flagText('WMS_RULE', 'LOW_ALTITUDE_THRESHOLD', ...(unchecked.some((u) => u.index === 0 && u.altM !== null) ? ['FIRST_NIGHT_UNCHECKED'] : []), 'NOT_A_VERDICT'),
  };
}

// ---------------------------------------------------------------------------
// Altitude illness: coarse population bands only
// ---------------------------------------------------------------------------

const AMS_BANDS = ['low', 'moderate', 'high'];
const NEAREST_ANCHOR_NOTE = 'nearest sourced point, for reference only; not an estimate or a bound for the queried altitude';

// Prevalence bracket for a sleeping altitude from the Maggiorini ladder.
// No interpolation: the bracket is the pair of sourced anchors either side.
// Outside 2850-4559 m (every camp on an 8000 m route above base camp) nothing is sourced
// (notes §4 gaps), so no band and no number are returned, only nearestAnchor as a reference.
// Modifiers are reported by direction only; the notes give no usable multipliers.
export function amsRiskBand(sleepAltM, { priorHistory = false, gainLast24hM = null, acclimatisedAltM = null } = {}) {
  num(sleepAltM, 'sleepAltM');
  const A = AMS_PREVALENCE_ANCHORS;
  const top = A[A.length - 1];
  let prevalencePct = { low: null, high: null };
  let band;
  let withinData = false;
  let nearestAnchor = null;
  const anchorRef = (a) => ({ altM: a.altM, prevalencePct: a.prevalencePct, verified: false, note: NEAREST_ANCHOR_NOTE });
  if (sleepAltM < A[0].altM) {
    band = 'below-data-range';
    nearestAnchor = anchorRef(A[0]);
  } else if (sleepAltM > top.altM) {
    band = 'above-data-range';
    nearestAnchor = anchorRef(top);
  } else {
    // 2850-3050 low, 3050-3650 moderate, 3650-4559 high (top anchor included)
    const i = sleepAltM === top.altM ? A.length - 2 : A.findIndex((a, k) => sleepAltM >= a.altM && sleepAltM < A[k + 1].altM);
    prevalencePct = { low: A[i].prevalencePct, high: A[i + 1].prevalencePct };
    band = AMS_BANDS[i];
    withinData = true;
  }
  const modifiers = [];
  if (priorHistory) modifiers.push({ factor: 'prior altitude illness', direction: 'raises', quantified: false });
  if (gainLast24hM !== null && gainLast24hM > CONSTANTS.RICHALET_GAIN_M) {
    modifiers.push({ factor: `sleeping-altitude gain over ${CONSTANTS.RICHALET_GAIN_M} m/day`, direction: 'raises', quantified: false });
  }
  if (acclimatisedAltM !== null && acclimatisedAltM >= sleepAltM) {
    modifiers.push({ factor: 'pre-exposure / acclimatised to this altitude', direction: 'lowers', quantified: false });
  }
  return {
    band, prevalencePct, withinData, nearestAnchor, modifiers,
    populationLevel: true, population: 'Alpine hut climbers, mixed acclimatisation (Maggiorini 1990)',
    tier: 2, verified: false,
    flags: flagText('POPULATION_LEVEL', 'AMS_DATA_SCOPE', 'NOT_A_VERDICT'),
  };
}

// HAPE incidence bracket (notes §4, Bartsch & Swenson 2013). Sourced points:
// 0.2 % at 4500 m reached in 4 days, 2 % at 5500 m in 7 days; 6 % / 15 % under
// "less favourable conditions" (taken here as rapid ascent - see flag).
export function hapeIndicator(altM, { rapidAscent = false } = {}) {
  num(altM, 'altM');
  const lo = rapidAscent ? 6 : 0.2;
  const hi = rapidAscent ? 15 : 2;
  let incidencePct = { low: null, high: null };
  let band;
  let withinData = false;
  let nearestAnchor = null;
  if (altM < 4500) {
    band = 'below-data-range';
    nearestAnchor = { altM: 4500, incidencePct: lo, verified: false, note: NEAREST_ANCHOR_NOTE };
  } else if (altM <= 5500) {
    incidencePct = { low: lo, high: hi }; band = rapidAscent ? 'elevated' : 'rare'; withinData = true;
  } else {
    band = 'above-data-range';
    nearestAnchor = { altM: 5500, incidencePct: hi, verified: false, note: NEAREST_ANCHOR_NOTE };
  }
  return {
    band, incidencePct, withinData, nearestAnchor, rapidAscent,
    rapidAscentConditionVerified: false,
    populationLevel: true, population: 'unknown HAPE history; trekking/Alpine ascent profiles',
    tier: 2, verified: false,
    flags: flagText('POPULATION_LEVEL', 'HAPE_HACE_DATA_SCOPE', 'NOT_A_VERDICT'),
  };
}

// HACE: the notes hold no sourced HACE-only incidence. Returns the combined
// HACE/HAPE review range and the recall-only HACE figure, clearly separated.
// The review range carries no altitude in the source, so it is only attached
// inside the module's 4000-5500 m HAPE/HACE scope and is null elsewhere.
export function haceIndicator(altM) {
  num(altM, 'altM');
  const inRecallRange = altM >= 4000 && altM <= 5000;
  const withinData = altM >= 4000 && altM <= 5500;
  return {
    band: altM < 4000 ? 'below-data-range' : altM <= 5500 ? 'rare' : 'above-data-range',
    combinedHaceHapeIncidencePct: withinData
      ? { low: 0.1, high: 4, verified: false, altitudeRangeStatedInSource: false, status: 'review-literature range; altitude range not stated in source' }
      : null,
    haceIncidencePct: inRecallRange ? { low: 0.5, high: 1, verified: false, status: 'recall, unverified' } : null,
    withinData,
    prodromeNote: FLAGS.NO_HEADACHE_GATE,
    populationLevel: true,
    tier: 2, verified: false,
    flags: flagText('POPULATION_LEVEL', 'HAPE_HACE_DATA_SCOPE', 'NO_HEADACHE_GATE', 'NOT_A_VERDICT'),
  };
}

// ---------------------------------------------------------------------------
// Supplemental oxygen
// ---------------------------------------------------------------------------

// Endurance of a cylinder holding `litres` of gas at a constant `flowLpm`.
// ideal = litres / flow; low/high apply the 10 % / 5 % reserve factor.
export function bottleDurationHours(litres, flowLpm) {
  nonNeg(litres, 'litres');
  if (num(flowLpm, 'flowLpm') <= 0) throw new RangeError('flowLpm must be > 0');
  const ideal = litres / flowLpm / 60;
  const r = CONSTANTS.BOTTLE_RESERVE_FRACTION;
  return {
    ideal, low: ideal * (1 - r.high), high: ideal * (1 - r.low),
    tier: 1, verified: false, flags: flagText('BOTTLE_IDEAL'),
  };
}

function pio2ToAltitudeM(pio2) {
  // Ambient-air pressure that would give this inspired PO2, then West inverse.
  return equivalentAltitudeM(pio2 / CONSTANTS.FIO2_AIR + CONSTANTS.WATER_VAPOUR_TORR);
}

// Altitude whose ambient air gives the same inspired PO2 as breathing
// constant-flow oxygen at altM. Returned as a range:
//   low  = note author's formula (regulator litres expanded to BTPS), best mask - larger benefit
//   high = flow taken volumetrically at ambient conditions (matches the
//          J Travel Med 2020 model's "close to 50 mmHg"), poorest mask - smaller benefit
// Options: activity "rest"|"sleep"|"climbing"|"max" (sets minute ventilation),
// veLpm to override it, efficiency (mask delivery fraction, 0..1; about 0.5
// for a simple mask, 0.9+ with a reservoir per the notes), pressureTorr to
// use live pressure instead of the West model.
// efficiency omitted: the range spans CONSTANTS.MASK_EFFICIENCY (1 at the low end,
// 0.5 at the high end). A number fixes it at both ends.
export function effectiveAltitudeOnOxygen(altM, flowLpm, { activity = 'climbing', veLpm, efficiency, pressureTorr } = {}) {
  num(altM, 'altM');
  nonNeg(flowLpm, 'flowLpm');
  const C = CONSTANTS;
  const ve = veLpm ?? C.VE_LPM[activity];
  if (!(ve > 0)) throw new RangeError(`unknown activity "${activity}" or invalid veLpm`);
  const effGiven = efficiency !== undefined && efficiency !== null;
  if (effGiven && (num(efficiency, 'efficiency') < 0 || efficiency > 1)) throw new RangeError('efficiency must be within 0..1');
  const eff = effGiven ? { low: efficiency, high: efficiency } : { ...C.MASK_EFFICIENCY };
  const pb = pressureTorr ?? barometricPressureTorr(altM);
  const dry = pb - C.WATER_VAPOUR_TORR;
  if (dry <= 0) throw new RangeError('pressure too low');

  const fio2For = (flowAtLung, eta) => Math.min(1, C.FIO2_AIR + (1 - C.FIO2_AIR) * eta * flowAtLung / ve);
  const flowBtps = flowLpm * (760 / dry) * (310 / 273); // notes §5: STPD -> BTPS
  const fio2Author = fio2For(flowBtps, eff.high);
  const fio2Ambient = fio2For(flowLpm, eff.low);
  const pio2Author = fio2Author * dry;
  const pio2Ambient = fio2Ambient * dry;
  const noO2 = equivalentAltitudeM(pb);

  return {
    low: Math.max(0, pio2ToAltitudeM(pio2Author)),
    high: Math.max(0, pio2ToAltitudeM(pio2Ambient)),
    withoutOxygenM: noO2,
    pio2Torr: { low: pio2Ambient, high: pio2Author },
    fio2: { low: fio2Ambient, high: fio2Author },
    veLpm: ve, efficiency: eff, efficiencyAssumed: !effGiven, pressureTorr: pb,
    largestUnresolvedParameter: 'regulator-litre calibration (BTPS-expanded vs ambient volumetric)',
    tier: 3, verified: false,
    flags: flagText('OXYGEN_LARGEST_UNRESOLVED', 'OXYGEN_MASK_EFFICIENCY', 'OXYGEN_VENTILATION', 'POPULATION_LEVEL'),
  };
}

// ---------------------------------------------------------------------------
// Cold
// ---------------------------------------------------------------------------

// Standard metric wind-chill index (2001 JAG/TI; notes §7 inference):
// T in deg C, V in km/h at 10 m. Below the index's lower wind limit the air
// temperature is returned unchanged. Sea-level formula: see FLAGS.WIND_CHILL_VALIDITY.
export function windChillC(tempC, windKmh) {
  num(tempC, 'tempC');
  nonNeg(windKmh, 'windKmh');
  if (windKmh < CONSTANTS.WIND_CHILL_MIN_WIND_KMH) return tempC;
  const v = Math.pow(windKmh, 0.16);
  return 13.12 + 0.6215 * tempC - 11.37 * v + 0.3965 * tempC * v;
}

// Wind chill with its validity status spelled out.
export function windChillDetail(tempC, windKmh, { altM = null } = {}) {
  const valueC = windChillC(tempC, windKmh);
  const withinIndexRange = tempC <= CONSTANTS.WIND_CHILL_MAX_TEMP_C && windKmh >= CONSTANTS.WIND_CHILL_MIN_WIND_KMH;
  return {
    valueC, withinIndexRange,
    altitudeAdjusted: false,
    // Direction of the known bias at altitude (thinner air, less convective loss).
    biasAtAltitude: altM !== null && altM > 0 ? 'sea-level formula overstates heat loss at altitude; magnitude not sourced' : null,
    tier: altM !== null && altM > CONSTANTS.DETERIORATION_M ? 2 : 1, verified: false,
    flags: flagText('WIND_CHILL_VALIDITY'),
  };
}

// Coarse facial-frostbite time band from a wind-chill temperature, anchored
// only on the points quoted in notes §7. minutes.min/max null = no sourced bound.
// Above 0 C there is no frostbite time at all: minutes is null.
export function frostbiteTimeBand(windChillTempC) {
  num(windChillTempC, 'windChillTempC');
  let band;
  let minutes;
  if (windChillTempC > CONSTANTS.FROSTBITE_MAX_WIND_CHILL_C) { band = 'above-freezing-no-frostbite-time'; minutes = null; }
  else if (windChillTempC > -28) { band = 'over-30-min'; minutes = { min: 30, max: null }; }
  else if (windChillTempC > -45) { band = '7-to-30-min'; minutes = { min: 7, max: 30 }; }
  else if (windChillTempC > -65) { band = '1-to-7-min'; minutes = { min: 1, max: 7 }; }
  else { band = 'under-1-min'; minutes = { min: null, max: 1 }; }
  return {
    band, minutes, applicable: minutes !== null, exposedSkinOnly: true,
    tier: 2, verified: false,
    flags: flagText('FROSTBITE_BANDS', 'WIND_CHILL_VALIDITY', 'POPULATION_LEVEL', 'NOT_A_VERDICT'),
  };
}
