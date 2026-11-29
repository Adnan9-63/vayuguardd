import type { HouseholdProfile, ImpactDelta } from '../schemas/index.js';
import { evaluateIaqScenario } from './iaq.js';

export const CARBON_FACTORS_2026 = {
  indiaGridKgCo2PerKwh: 0.675,
  rooftopSolarKgCo2PerKwh: 0.045,
  ipccLpgKgCo2ePerKg: 2.983,
  dailyLpgKg: 0.4,
  dailyInductionKwh: 3.35,
  dailyPipedGasCo2eKg: 1.15,
  dailyBiomassCo2eKg: 2.4,
  transportKgCo2ePerPkm: {
    car_petrol: 0.17,
    carpool: 0.085,
    auto_rickshaw: 0.08,
    two_wheeler: 0.06,
    bus_ev: 0.05,
    metro: 0.03,
    walk_cycle_wfh: 0.0,
  },
} as const;

const PURIFIER_WATTS: Record<HouseholdProfile['home']['purifierType'], number> = {
  none: 0,
  hepa_150: 35,
  cr_box_low_350: 28,
  cr_box_med_681: 45,
};

const TRANSIT_EXPOSURE_FACTOR: Record<HouseholdProfile['commute']['mode'], number> = {
  car_petrol: 0.75,
  carpool: 0.75,
  auto_rickshaw: 1.35,
  two_wheeler: 1.35,
  bus_ev: 0.85,
  metro: 0.55,
  walk_cycle_wfh: 1.05,
};

interface MemberRate {
  readonly indoorM3PerH: number;
  readonly transitM3PerH: number;
  readonly exerciseM3PerH: number;
}

const MEMBER_RATES: Record<'adult' | 'child' | 'elderly', MemberRate> = {
  adult: { indoorM3PerH: 0.54, transitM3PerH: 0.72, exerciseM3PerH: 1.8 },
  child: { indoorM3PerH: 0.36, transitM3PerH: 0.48, exerciseM3PerH: 1.25 },
  elderly: { indoorM3PerH: 0.48, transitM3PerH: 0.62, exerciseM3PerH: 1.35 },
};

export const MORTALITY_RISK_DISCLOSURE =
  'Berkeley Earth equivalence (22 ug/m3 PM2.5 = 1 cigarette/day) reflects chronic cardiovascular/respiratory mortality risk rather than chemical equivalence and exhibits non-linear saturation at extreme concentrations.';

function round4(value: number): number {
  const rounded = Math.round(value * 10000) / 10000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function computeCigaretteEquivalents(
  segments: readonly { concUgM3: number; hours: number }[],
): number {
  let weightedSum = 0;
  for (const seg of segments) {
    const c = Number.isFinite(seg.concUgM3) && seg.concUgM3 >= 0 ? seg.concUgM3 : 0;
    const t = Number.isFinite(seg.hours) && seg.hours >= 0 ? seg.hours : 0;
    weightedSum += c * t;
  }
  return round4(weightedSum / (22 * 24));
}

function getActiveMemberRates(occupants: HouseholdProfile['occupants']): MemberRate[] {
  const list: MemberRate[] = [];
  if (occupants.adults > 0) list.push(MEMBER_RATES.adult);
  if (occupants.children > 0) list.push(MEMBER_RATES.child);
  if (occupants.elderly > 0) list.push(MEMBER_RATES.elderly);
  const mult = (occupants.respiratoryRisk ? 1.15 : 1) * (occupants.pregnant ? 1.12 : 1);
  return list.map((m) => ({
    indoorM3PerH: m.indoorM3PerH * mult,
    transitM3PerH: m.transitM3PerH * mult,
    exerciseM3PerH: m.exerciseM3PerH * mult,
  }));
}

function computeMemberExposure(
  profile: HouseholdProfile,
  cinUgM3: number,
  coutUgM3: number,
  rate: MemberRate,
): { dailyInhaledUg: number; cigaretteEq: number } {
  const c = profile.commute;
  const transitHours = c.mode === 'walk_cycle_wfh' && c.oneWayKm === 0 ? 0 : c.dailyHoursInTransit;
  const indoorHours = Math.max(0, 24 - transitHours - c.outdoorExerciseHours);
  const transitConc = coutUgM3 * TRANSIT_EXPOSURE_FACTOR[c.mode];
  const exerciseConc = coutUgM3 * 1.1;
  const dose =
    cinUgM3 * rate.indoorM3PerH * indoorHours +
    transitConc * rate.transitM3PerH * transitHours +
    exerciseConc * rate.exerciseM3PerH * c.outdoorExerciseHours;
  const cigaretteEq = computeCigaretteEquivalents([
    { concUgM3: cinUgM3, hours: indoorHours },
    { concUgM3: transitConc, hours: transitHours },
    { concUgM3: exerciseConc, hours: c.outdoorExerciseHours },
  ]);
  return { dailyInhaledUg: round4(dose), cigaretteEq };
}

export function computeDailyCommuteCo2e(commute: HouseholdProfile['commute']): number {
  return round4(commute.oneWayKm * commute.tripsPerDay * CARBON_FACTORS_2026.transportKgCo2ePerPkm[commute.mode]);
}

export function computeCookingCo2e(fuel: HouseholdProfile['home']['cookingFuel']): number {
  if (fuel === 'lpg') return round4(CARBON_FACTORS_2026.dailyLpgKg * CARBON_FACTORS_2026.ipccLpgKgCo2ePerKg);
  if (fuel === 'piped_gas') return CARBON_FACTORS_2026.dailyPipedGasCo2eKg;
  if (fuel === 'biomass') return CARBON_FACTORS_2026.dailyBiomassCo2eKg;
  const factor =
    fuel === 'induction_grid'
      ? CARBON_FACTORS_2026.indiaGridKgCo2PerKwh
      : CARBON_FACTORS_2026.rooftopSolarKgCo2PerKwh;
  return round4(CARBON_FACTORS_2026.dailyInductionKwh * factor);
}

export function computePurifierElectricity(
  purifierType: HouseholdProfile['home']['purifierType'],
): { kwhPerDay: number; co2eKgPerDay: number } {
  const kwhPerDay = round4((PURIFIER_WATTS[purifierType] / 1000) * 24);
  return { kwhPerDay, co2eKgPerDay: round4(kwhPerDay * CARBON_FACTORS_2026.indiaGridKgCo2PerKwh) };
}

export function evaluateLpgVsInductionTradeoff(
  baseline: HouseholdProfile,
  coutUgM3: number,
): ImpactDelta['lpgVsInductionTradeoff'] {
  const lpgCin = evaluateIaqScenario('lpg', 'LPG', { ...baseline.home, cookingFuel: 'lpg' }, coutUgM3).cinUgM3;
  const indCin = evaluateIaqScenario('ind', 'Induction', { ...baseline.home, cookingFuel: 'induction_grid' }, coutUgM3).cinUgM3;
  const lpgCo2 = computeCookingCo2e('lpg');
  const gridDelta = round4(computeCookingCo2e('induction_grid') - lpgCo2);
  const solarDelta = round4(computeCookingCo2e('induction_solar') - lpgCo2);
  const iaqCut = round4(lpgCin - indCin);
  return {
    applicable: baseline.home.cookingFuel === 'lpg' || baseline.home.cookingFuel === 'piped_gas',
    iaqPm25CutUgM3: iaqCut,
    gridCo2eDeltaKgPerDay: gridDelta,
    solarCo2eDeltaKgPerDay: solarDelta,
    requiresSolarForNetCarbonWin: gridDelta > 0,
    summary: `Switching LPG to grid induction cuts indoor PM2.5 by ${String(iaqCut)} ug/m3 immediately, but adds +${String(gridDelta)} kg CO2e/day on India CEA v22.0 grid (0.675 kg CO2/kWh) unless paired with rooftop solar PV (0.045 kg CO2/kWh, saving ${String(Math.abs(solarDelta))} kg CO2e/day).`,
  };
}

export function computeImpactDelta(
  baseline: HouseholdProfile,
  projected: HouseholdProfile,
  baselineCinUgM3: number,
  projectedCinUgM3: number,
  coutUgM3: number,
): ImpactDelta {
  const members = getActiveMemberRates(baseline.occupants);
  const baseResults = members.map((m) => computeMemberExposure(baseline, baselineCinUgM3, coutUgM3, m));
  const projResults = members.map((m) => computeMemberExposure(projected, projectedCinUgM3, coutUgM3, m));
  const deltas = baseResults.map((b, i) => round4((projResults[i]?.dailyInhaledUg ?? b.dailyInhaledUg) - b.dailyInhaledUg));
  const basePrimary = baseResults[0] ?? { dailyInhaledUg: 0, cigaretteEq: 0 };
  const projPrimary = projResults[0] ?? basePrimary;
  const commuteSaved = round4(computeDailyCommuteCo2e(baseline.commute) - computeDailyCommuteCo2e(projected.commute));
  const cookingDelta = round4(computeCookingCo2e(projected.home.cookingFuel) - computeCookingCo2e(baseline.home.cookingFuel));
  const basePurifier = computePurifierElectricity(baseline.home.purifierType);
  const projPurifier = computePurifierElectricity(projected.home.purifierType);
  const netDelta = round4(cookingDelta + round4(projPurifier.co2eKgPerDay - basePurifier.co2eKgPerDay) - commuteSaved);
  return {
    baselineDailyInhaledUg: basePrimary.dailyInhaledUg,
    projectedDailyInhaledUg: projPrimary.dailyInhaledUg,
    dailyInhaledDeltaUg: round4(projPrimary.dailyInhaledUg - basePrimary.dailyInhaledUg),
    sensitiveMemberMaxDeltaUg: round4(Math.max(...deltas)),
    baselineCigaretteEqPerDay: basePrimary.cigaretteEq,
    projectedCigaretteEqPerDay: projPrimary.cigaretteEq,
    mortalityRiskDisclosure: MORTALITY_RISK_DISCLOSURE,
    commuteCo2eSavedKgPerDay: commuteSaved,
    cookingCo2eDeltaKgPerDay: cookingDelta,
    purifierElectricityKwhPerDay: projPurifier.kwhPerDay,
    purifierElectricityCo2eKgPerDay: projPurifier.co2eKgPerDay,
    netCo2eDeltaKgPerDay: netDelta,
    netCo2eSavedKgPerDay: round4(-netDelta),
    lpgVsInductionTradeoff: evaluateLpgVsInductionTradeoff(baseline, coutUgM3),
  };
}
