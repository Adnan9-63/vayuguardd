import type { HomeConfigSchema, IaqScenario } from '../schemas/index.js';
import type { z } from 'zod';

type HomeConfig = z.infer<typeof HomeConfigSchema>;

interface EnvelopeParams {
  readonly penetrationFactorP: number;
  readonly airChangesPerHourA: number;
}

const PM25_DEPOSITION_RATE_K = 0.2;
const RANGE_HOOD_RETENTION_FACTOR = 0.25;

const ENVELOPE_BY_TIER: Record<HomeConfig['ventilationTier'], EnvelopeParams> = {
  leaky: { penetrationFactorP: 0.85, airChangesPerHourA: 1.2 },
  standard: { penetrationFactorP: 0.72, airChangesPerHourA: 0.65 },
  weatherstripped: { penetrationFactorP: 0.55, airChangesPerHourA: 0.28 },
};

export const CADR_BY_PURIFIER: Record<HomeConfig['purifierType'], number> = {
  none: 0,
  hepa_150: 150,
  cr_box_low_350: 350,
  cr_box_med_681: 681,
};

const COOKING_SOURCE_UG_PER_H: Record<HomeConfig['cookingFuel'], number> = {
  biomass: 18000,
  lpg: 3200,
  piped_gas: 2800,
  induction_grid: 1200,
  induction_solar: 1200,
};

const MOSQUITO_COIL_UG_PER_H = 6500;
const INCENSE_UG_PER_H = 2400;
const SWEEPING_SOURCE_UG_PER_H: Record<HomeConfig['sweepingMethod'], number> = {
  dry_broom: 1500,
  damp_mop: 150,
};

export interface MassBalanceInput {
  readonly coutUgM3: number;
  readonly penetrationFactorP: number;
  readonly airChangesPerHourA: number;
  readonly depositionRateK: number;
  readonly indoorSourceUgPerH: number;
  readonly roomVolumeM3: number;
  readonly cadrM3PerH: number;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function nonNeg(value: number, fallback = 0): number {
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

function pos(value: number, fallback: number): number {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export function solveSteadyStateCin(input: MassBalanceInput): number {
  const safeCout = nonNeg(input.coutUgM3);
  const safeP = Math.min(1, nonNeg(input.penetrationFactorP));
  const safeA = pos(input.airChangesPerHourA, 0.28);
  const safeK = nonNeg(input.depositionRateK, PM25_DEPOSITION_RATE_K);
  const safeS = nonNeg(input.indoorSourceUgPerH);
  const safeV = pos(input.roomVolumeM3, 60);
  const safeCadr = nonNeg(input.cadrM3PerH);
  const numerator = safeP * safeA * safeCout + safeS / safeV;
  const denominator = safeA + safeK + safeCadr / safeV;
  return numerator / denominator;
}

export function computeIndoorSourceRate(home: HomeConfig): number {
  const rawCooking = COOKING_SOURCE_UG_PER_H[home.cookingFuel];
  const cooking = home.hasRangeHood ? rawCooking * RANGE_HOOD_RETENTION_FACTOR : rawCooking;
  const coil = home.usesMosquitoCoil ? MOSQUITO_COIL_UG_PER_H : 0;
  const incense = home.usesIncense ? INCENSE_UG_PER_H : 0;
  return cooking + coil + incense + SWEEPING_SOURCE_UG_PER_H[home.sweepingMethod];
}

export function evaluateIaqScenario(
  scenarioId: string,
  label: string,
  home: HomeConfig,
  coutUgM3: number,
): IaqScenario {
  const envelope = ENVELOPE_BY_TIER[home.ventilationTier];
  const indoorSourceUgPerH = computeIndoorSourceRate(home);
  const cadrM3PerH = CADR_BY_PURIFIER[home.purifierType];
  const safeCout = nonNeg(coutUgM3);
  const cinRaw = solveSteadyStateCin({
    coutUgM3: safeCout,
    penetrationFactorP: envelope.penetrationFactorP,
    airChangesPerHourA: envelope.airChangesPerHourA,
    depositionRateK: PM25_DEPOSITION_RATE_K,
    indoorSourceUgPerH,
    roomVolumeM3: home.roomVolumeM3,
    cadrM3PerH,
  });
  return {
    scenarioId,
    label,
    coutUgM3: round2(safeCout),
    penetrationFactorP: envelope.penetrationFactorP,
    airChangesPerHourA: envelope.airChangesPerHourA,
    depositionRateK: PM25_DEPOSITION_RATE_K,
    indoorSourceUgPerH: round2(indoorSourceUgPerH),
    roomVolumeM3: home.roomVolumeM3,
    cadrM3PerH,
    cinUgM3: round2(cinRaw),
    indoorOutdoorRatio: safeCout > 0 ? round2(cinRaw / safeCout) : 0,
  };
}
