import { describe, expect, it } from 'vitest';
import {
  CADR_BY_PURIFIER,
  computeIndoorSourceRate,
  evaluateIaqScenario,
  solveSteadyStateCin,
} from '../../src/lib/engine/iaq.js';
import {
  CARBON_FACTORS_2026,
  computeCigaretteEquivalents,
  computeCookingCo2e,
  computeDailyCommuteCo2e,
  computeImpactDelta,
  computePurifierElectricity,
  evaluateLpgVsInductionTradeoff,
  MORTALITY_RISK_DISCLOSURE,
} from '../../src/lib/engine/impact.js';
import {
  IaqScenarioSchema,
  ImpactDeltaSchema,
  type HouseholdProfile,
} from '../../src/lib/schemas/index.js';

const DELHI_BASE_HOME: HouseholdProfile['home'] = {
  roomVolumeM3: 60,
  ventilationTier: 'standard',
  cookingFuel: 'lpg',
  hasRangeHood: false,
  usesMosquitoCoil: false,
  usesIncense: false,
  sweepingMethod: 'dry_broom',
  purifierType: 'none',
};

const DELHI_PROFILE: HouseholdProfile = {
  cityId: 'delhi',
  occupants: { adults: 2, children: 1, elderly: 1, respiratoryRisk: true, pregnant: false },
  home: DELHI_BASE_HOME,
  commute: {
    mode: 'car_petrol',
    oneWayKm: 10,
    tripsPerDay: 2,
    outdoorExerciseHours: 1,
    dailyHoursIndoors: 21,
    dailyHoursInTransit: 2,
  },
};

describe('IAQ Mass Balance Engine', () => {
  it('solves worked Delhi 280 ug/m3 steady-state mass balance accurately', () => {
    const baseIaq = evaluateIaqScenario('base', 'Baseline', DELHI_BASE_HOME, 280);
    expect(IaqScenarioSchema.safeParse(baseIaq).success).toBe(true);
    expect(baseIaq.indoorSourceUgPerH).toBe(4700);
    expect(baseIaq.cinUgM3).toBe(246.32);

    const mitIaq = evaluateIaqScenario(
      'mit',
      'Mitigated',
      {
        ...DELHI_BASE_HOME,
        ventilationTier: 'weatherstripped',
        hasRangeHood: true,
        sweepingMethod: 'damp_mop',
        purifierType: 'cr_box_med_681',
      },
      280,
    );
    expect(mitIaq.indoorSourceUgPerH).toBe(950);
    expect(mitIaq.cadrM3PerH).toBe(681);
    expect(mitIaq.cinUgM3).toBe(4.98);
  });

  it('verifies HEPA, CR-Box CADRs, source cuts, and invalid input guards', () => {
    expect(CADR_BY_PURIFIER.hepa_150).toBe(150);
    expect(CADR_BY_PURIFIER.cr_box_low_350).toBe(350);
    expect(CADR_BY_PURIFIER.cr_box_med_681).toBe(681);

    const dirtyHome: HouseholdProfile['home'] = { ...DELHI_BASE_HOME, usesMosquitoCoil: true, usesIncense: true };
    expect(computeIndoorSourceRate(dirtyHome)).toBe(13600);
    expect(computeIndoorSourceRate({ ...dirtyHome, usesMosquitoCoil: false })).toBe(7100);
    expect(
      solveSteadyStateCin({
        coutUgM3: -10,
        penetrationFactorP: 2,
        airChangesPerHourA: 0,
        depositionRateK: -1,
        indoorSourceUgPerH: Number.NaN,
        roomVolumeM3: -5,
        cadrM3PerH: -10,
      }),
    ).toBe(0);
  });
});

describe('Health Dose & 2026 Carbon Accounting Engine', () => {
  it('computes Berkeley Earth cigarette-equivalents and 2026 net CO2e savings', () => {
    expect(computeCigaretteEquivalents([{ concUgM3: 22, hours: 24 }])).toBe(1);
    expect(computeCigaretteEquivalents([{ concUgM3: 220, hours: 12 }, { concUgM3: 0, hours: 12 }])).toBe(5);
    expect(MORTALITY_RISK_DISCLOSURE).toContain('22 ug/m3');
    expect(CARBON_FACTORS_2026.indiaGridKgCo2PerKwh).toBe(0.675);
    expect(CARBON_FACTORS_2026.rooftopSolarKgCo2PerKwh).toBe(0.045);
    expect(CARBON_FACTORS_2026.ipccLpgKgCo2ePerKg).toBe(2.983);
    expect(computeDailyCommuteCo2e({ ...DELHI_PROFILE.commute, mode: 'car_petrol' })).toBe(3.4);
    expect(computeDailyCommuteCo2e({ ...DELHI_PROFILE.commute, mode: 'metro' })).toBe(0.6);
    expect(computeCookingCo2e('piped_gas')).toBe(1.15);
    expect(computeCookingCo2e('biomass')).toBe(2.4);
    expect(computePurifierElectricity('cr_box_low_350').kwhPerDay).toBe(0.672);

    const projected: HouseholdProfile = {
      ...DELHI_PROFILE,
      home: { ...DELHI_BASE_HOME, purifierType: 'cr_box_med_681', hasRangeHood: true },
      commute: { ...DELHI_PROFILE.commute, mode: 'metro', outdoorExerciseHours: 0, dailyHoursIndoors: 22 },
    };
    const delta = computeImpactDelta(DELHI_PROFILE, projected, 246.32, 10, 280);
    expect(ImpactDeltaSchema.safeParse(delta).success).toBe(true);
    expect(delta.commuteCo2eSavedKgPerDay).toBe(2.8);
    expect(delta.purifierElectricityKwhPerDay).toBe(1.08);
    expect(delta.purifierElectricityCo2eKgPerDay).toBe(0.729);
    expect(delta.netCo2eSavedKgPerDay).toBe(2.071);
    expect(delta.dailyInhaledDeltaUg).toBeLessThan(0);
  });

  it('explicitly flags LPG-vs-Induction India-grid vs solar PV trade-off', () => {
    const tradeoff = evaluateLpgVsInductionTradeoff(DELHI_PROFILE, 280);
    expect(tradeoff.applicable).toBe(true);
    expect(tradeoff.iaqPm25CutUgM3).toBeGreaterThan(0);
    expect(tradeoff.gridCo2eDeltaKgPerDay).toBeGreaterThan(1);
    expect(tradeoff.solarCo2eDeltaKgPerDay).toBeLessThan(-1);
    expect(tradeoff.requiresSolarForNetCarbonWin).toBe(true);
  });
});
