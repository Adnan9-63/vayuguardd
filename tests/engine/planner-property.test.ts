import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { buildDemoTelemetry, CITY_DIRECTORY } from '../../src/lib/engine/cities.js';
import { buildDeterministicPlan, doNoHarmGuard } from '../../src/lib/engine/planner.js';
import {
  ActionIdSchema,
  DeterministicPlanSchema,
  GeminiExplanationResponseSchema,
  HouseholdProfileSchema,
  RoutineWindowSchema,
  type GeminiExplanationResponse,
  type HouseholdProfile,
} from '../../src/lib/schemas/index.js';

const householdArbitrary: fc.Arbitrary<HouseholdProfile> = fc
  .record({
    cityId: fc.constantFrom(...CITY_DIRECTORY.map((c) => c.id)),
    adults: fc.integer({ min: 1, max: 5 }),
    children: fc.integer({ min: 0, max: 3 }),
    elderly: fc.integer({ min: 0, max: 3 }),
    respiratoryRisk: fc.boolean(),
    pregnant: fc.boolean(),
    roomVolumeM3: fc.integer({ min: 20, max: 200 }),
    ventilationTier: fc.constantFrom('leaky', 'standard', 'weatherstripped'),
    cookingFuel: fc.constantFrom('lpg', 'piped_gas', 'induction_grid', 'induction_solar', 'biomass'),
    hasRangeHood: fc.boolean(),
    usesMosquitoCoil: fc.boolean(),
    usesIncense: fc.boolean(),
    sweepingMethod: fc.constantFrom('dry_broom', 'damp_mop'),
    purifierType: fc.constantFrom('none', 'hepa_150', 'cr_box_low_350', 'cr_box_med_681'),
    mode: fc.constantFrom(
      'car_petrol', 'carpool', 'auto_rickshaw', 'two_wheeler', 'bus_ev', 'metro', 'walk_cycle_wfh',
    ),
    oneWayKm: fc.integer({ min: 0, max: 40 }),
    tripsPerDay: fc.integer({ min: 0, max: 4 }),
    outdoorExerciseHours: fc.integer({ min: 0, max: 3 }),
    dailyHoursInTransit: fc.integer({ min: 0, max: 4 }),
  })
  .map((r) => ({
    cityId: r.cityId,
    occupants: {
      adults: r.adults, children: r.children, elderly: r.elderly,
      respiratoryRisk: r.respiratoryRisk, pregnant: r.pregnant,
    },
    home: {
      roomVolumeM3: r.roomVolumeM3, ventilationTier: r.ventilationTier, cookingFuel: r.cookingFuel,
      hasRangeHood: r.hasRangeHood, usesMosquitoCoil: r.usesMosquitoCoil, usesIncense: r.usesIncense,
      sweepingMethod: r.sweepingMethod, purifierType: r.purifierType,
    },
    commute: {
      mode: r.mode, oneWayKm: r.oneWayKm, tripsPerDay: r.tripsPerDay,
      outdoorExerciseHours: r.outdoorExerciseHours,
      dailyHoursIndoors: 24 - r.outdoorExerciseHours - r.dailyHoursInTransit,
      dailyHoursInTransit: r.dailyHoursInTransit,
    },
  }));

describe('Planner & DoNoHarmGuard Unit Verification', () => {
  it('rejects India-grid induction swap and approves solar PV + Metro + CR-Box', () => {
    const profile: HouseholdProfile = {
      cityId: 'delhi',
      occupants: { adults: 2, children: 1, elderly: 0, respiratoryRisk: true, pregnant: true },
      home: {
        roomVolumeM3: 60, ventilationTier: 'leaky', cookingFuel: 'lpg', hasRangeHood: false,
        usesMosquitoCoil: true, usesIncense: true, sweepingMethod: 'dry_broom', purifierType: 'none',
      },
      commute: {
        mode: 'car_petrol', oneWayKm: 12, tripsPerDay: 2, outdoorExerciseHours: 1,
        dailyHoursIndoors: 21, dailyHoursInTransit: 2,
      },
    };
    const plan = buildDeterministicPlan(profile, buildDemoTelemetry('delhi'));
    expect(DeterministicPlanSchema.safeParse(plan).success).toBe(true);
    expect(plan.rejectedActions.map((a) => a.actionId)).toContain('SWITCH_LPG_TO_INDUCTION_GRID');
    const recIds = plan.recommendedActions.map((a) => a.actionId);
    expect(recIds).toContain('SWITCH_LPG_TO_INDUCTION_SOLAR');
    expect(recIds).toContain('SHIFT_COMMUTE_TO_METRO');
    expect(recIds).toContain('DEPLOY_CR_BOX_MED');
    expect(plan.impact.netCo2eSavedKgPerDay).toBeGreaterThan(0);
    expect(plan.impact.sensitiveMemberMaxDeltaUg).toBeLessThan(0);
  });

  it('enforces DoNoHarmGuard and validates GeminiExplanationResponseSchema', () => {
    const baseImpact = buildDeterministicPlan(
      {
        cityId: 'bengaluru',
        occupants: { adults: 1, children: 0, elderly: 0, respiratoryRisk: false, pregnant: false },
        home: {
          roomVolumeM3: 50, ventilationTier: 'standard', cookingFuel: 'lpg', hasRangeHood: true,
          usesMosquitoCoil: false, usesIncense: false, sweepingMethod: 'damp_mop', purifierType: 'none',
        },
        commute: {
          mode: 'walk_cycle_wfh', oneWayKm: 0, tripsPerDay: 0, outdoorExerciseHours: 0,
          dailyHoursIndoors: 24, dailyHoursInTransit: 0,
        },
      },
      buildDemoTelemetry('bengaluru'),
    ).impact;

    expect(doNoHarmGuard({ ...baseImpact, sensitiveMemberMaxDeltaUg: 5 }).ok).toBe(false);
    expect(doNoHarmGuard({ ...baseImpact, netCo2eDeltaKgPerDay: 0.5 }).ok).toBe(false);
    expect(doNoHarmGuard({ ...baseImpact, sensitiveMemberMaxDeltaUg: -1, netCo2eDeltaKgPerDay: 0 }).ok).toBe(true);

    const sampleExplanation: GeminiExplanationResponse = {
      headline: 'Severe Delhi inversion requires sealed windows and CR-Box filtration',
      situationSummary: 'Outdoor PM2.5 averages 280 ug/m3 with shallow morning inversion trapping emissions.',
      actionExplanations: [{ actionId: 'DEPLOY_CR_BOX_MED', rationale: 'Provides 681 m3/h clean air.', implementationTip: 'Run continuously.' }],
      tradeoffNote: 'Grid induction increases CO2e unless paired with rooftop solar PV.',
      safetyDisclaimer: 'Seek medical care if symptoms occur.',
    };
    expect(GeminiExplanationResponseSchema.safeParse(sampleExplanation).success).toBe(true);
    expect(ActionIdSchema.safeParse('DEPLOY_CR_BOX_MED').success).toBe(true);
    expect(RoutineWindowSchema.safeParse(buildDemoTelemetry('delhi')).success).toBe(false);
    expect(GeminiExplanationResponseSchema.safeParse({ headline: 'Bad' }).success).toBe(false);
  });
});

describe('Property-Based Do-No-Harm & Determinism (200 Households)', () => {
  it('proves determinism and Do-No-Harm across 200 randomized households', () => {
    fc.assert(
      fc.property(householdArbitrary, (profile) => {
        expect(HouseholdProfileSchema.safeParse(profile).success).toBe(true);
        const snapshot = buildDemoTelemetry(profile.cityId);
        const planA = buildDeterministicPlan(profile, snapshot);
        const planB = buildDeterministicPlan(profile, snapshot);
        expect(planA).toEqual(planB);
        expect(DeterministicPlanSchema.safeParse(planA).success).toBe(true);
        expect(planA.impact.sensitiveMemberMaxDeltaUg).toBeLessThanOrEqual(0);
        expect(planA.impact.netCo2eDeltaKgPerDay).toBeLessThanOrEqual(0);
        for (const action of planA.recommendedActions) {
          expect(action.guardPassed).toBe(true);
          expect(action.impactDelta.sensitiveMemberMaxDeltaUg).toBeLessThanOrEqual(0);
          expect(action.impactDelta.netCo2eDeltaKgPerDay).toBeLessThanOrEqual(0);
        }
      }),
      { numRuns: 200 },
    );
  });
});
