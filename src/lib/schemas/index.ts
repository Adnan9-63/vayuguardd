import { z } from 'zod';

export const ActionIdSchema = z.enum([
  'SEAL_INVERSION_WINDOWS',
  'MIDDAY_CO2_VENTILATION',
  'DEPLOY_CR_BOX_LOW',
  'DEPLOY_CR_BOX_MED',
  'DEPLOY_HEPA_150',
  'WEATHERSTRIP_ENVELOPE',
  'REPLACE_COIL_WITH_NET',
  'CUT_INCENSE_SOURCE',
  'DAMP_MICROFIBER_MOP',
  'USE_DUCTED_RANGE_HOOD',
  'SWITCH_LPG_TO_INDUCTION_SOLAR',
  'SWITCH_LPG_TO_INDUCTION_GRID',
  'SHIFT_COMMUTE_TO_METRO',
  'SHIFT_COMMUTE_TO_EV_BUS',
  'SHIFT_COMMUTE_TO_WFH_ACTIVE',
  'MOVE_EXERCISE_INDOORS',
]);

export type ActionId = z.infer<typeof ActionIdSchema>;

const OccupantsSchema = z
  .object({
    adults: z.number().int().min(0).max(20),
    children: z.number().int().min(0).max(20),
    elderly: z.number().int().min(0).max(20),
    respiratoryRisk: z.boolean(),
    pregnant: z.boolean(),
  })
  .refine((o) => o.adults + o.children + o.elderly >= 1, {
    error: 'At least one occupant is required',
  });

export const HomeConfigSchema = z.object({
  roomVolumeM3: z.number().min(10).max(1000),
  ventilationTier: z.enum(['leaky', 'standard', 'weatherstripped']),
  cookingFuel: z.enum(['lpg', 'piped_gas', 'induction_grid', 'induction_solar', 'biomass']),
  hasRangeHood: z.boolean(),
  usesMosquitoCoil: z.boolean(),
  usesIncense: z.boolean(),
  sweepingMethod: z.enum(['dry_broom', 'damp_mop']),
  purifierType: z.enum(['none', 'hepa_150', 'cr_box_low_350', 'cr_box_med_681']),
});

const CommuteConfigSchema = z.object({
  mode: z.enum([
    'car_petrol',
    'carpool',
    'auto_rickshaw',
    'two_wheeler',
    'bus_ev',
    'metro',
    'walk_cycle_wfh',
  ]),
  oneWayKm: z.number().min(0).max(150),
  tripsPerDay: z.number().int().min(0).max(6),
  outdoorExerciseHours: z.number().min(0).max(6),
  dailyHoursIndoors: z.number().min(0).max(24),
  dailyHoursInTransit: z.number().min(0).max(12),
});

export const HouseholdProfileSchema = z
  .object({
    cityId: z.string().min(1).max(64),
    occupants: OccupantsSchema,
    home: HomeConfigSchema,
    commute: CommuteConfigSchema,
  })
  .refine(
    (p) =>
      p.commute.dailyHoursIndoors +
        p.commute.dailyHoursInTransit +
        p.commute.outdoorExerciseHours <=
      24,
    { error: 'Daily activity hours cannot exceed 24 hours' },
  );

export type HouseholdProfile = z.infer<typeof HouseholdProfileSchema>;

const HourlyTelemetryPointSchema = z.object({
  timeIso: z.string().min(10),
  pm2_5: z.number().min(0).max(2500),
  pm10: z.number().min(0).max(3500),
  no2: z.number().min(0).max(2500),
  so2: z.number().min(0).max(2500),
  o3: z.number().min(0).max(1500),
  coUgM3: z.number().min(0).max(250000),
  boundaryLayerHeightM: z.number().min(10).max(6000),
  temperatureC: z.number().min(-25).max(60),
  relativeHumidityPct: z.number().min(0).max(100),
});

export type HourlyTelemetryPoint = z.infer<typeof HourlyTelemetryPointSchema>;

export const TelemetrySnapshotSchema = z.object({
  source: z.enum(['open_meteo', 'demo_offline']),
  cityId: z.string().min(1),
  cityName: z.string().min(1),
  isNcr: z.boolean(),
  fetchedAtIso: z.string().min(10),
  hourly: z.array(HourlyTelemetryPointSchema).min(1).max(72),
});

export type TelemetrySnapshot = z.infer<typeof TelemetrySnapshotSchema>;

export const RoutineWindowSchema = z.object({
  startIso: z.string().min(10),
  endIso: z.string().min(10),
  startHour: z.number().int().min(0).max(23),
  endHour: z.number().int().min(0).max(23),
  kind: z.enum(['inversion_trap', 'dispersion_ventilation', 'moderate_caution']),
  avgPm25UgM3: z.number().min(0),
  avgBoundaryLayerHeightM: z.number().min(0),
  recommendedCo2TargetPpm: z.number().int().min(400).max(2000),
  guidance: z.string().min(1),
});

export type RoutineWindow = z.infer<typeof RoutineWindowSchema>;

export const IaqScenarioSchema = z.object({
  scenarioId: z.string().min(1),
  label: z.string().min(1),
  coutUgM3: z.number().min(0),
  penetrationFactorP: z.number().min(0).max(1),
  airChangesPerHourA: z.number().positive(),
  depositionRateK: z.number().min(0),
  indoorSourceUgPerH: z.number().min(0),
  roomVolumeM3: z.number().positive(),
  cadrM3PerH: z.number().min(0),
  cinUgM3: z.number().min(0),
  indoorOutdoorRatio: z.number().min(0),
});

export type IaqScenario = z.infer<typeof IaqScenarioSchema>;

const LpgVsInductionTradeoffSchema = z.object({
  applicable: z.boolean(),
  iaqPm25CutUgM3: z.number(),
  gridCo2eDeltaKgPerDay: z.number(),
  solarCo2eDeltaKgPerDay: z.number(),
  requiresSolarForNetCarbonWin: z.boolean(),
  summary: z.string().min(1),
});

export const ImpactDeltaSchema = z.object({
  baselineDailyInhaledUg: z.number().min(0),
  projectedDailyInhaledUg: z.number().min(0),
  dailyInhaledDeltaUg: z.number(),
  sensitiveMemberMaxDeltaUg: z.number(),
  baselineCigaretteEqPerDay: z.number().min(0),
  projectedCigaretteEqPerDay: z.number().min(0),
  mortalityRiskDisclosure: z.string().min(1),
  commuteCo2eSavedKgPerDay: z.number(),
  cookingCo2eDeltaKgPerDay: z.number(),
  purifierElectricityKwhPerDay: z.number().min(0),
  purifierElectricityCo2eKgPerDay: z.number().min(0),
  netCo2eDeltaKgPerDay: z.number(),
  netCo2eSavedKgPerDay: z.number(),
  lpgVsInductionTradeoff: LpgVsInductionTradeoffSchema,
});

export type ImpactDelta = z.infer<typeof ImpactDeltaSchema>;

const AqiSummarySchema = z.object({
  standardUsed: z.enum(['CPCB_NAQI', 'US_EPA_2024_FALLBACK']),
  fallbackReason: z.string().nullable(),
  primaryAqi: z.number().int().min(0),
  primaryCategory: z.string().min(1),
  dominantPollutant: z.string().min(1),
  usEpaPm25Aqi: z.number().int().min(0).nullable(),
  usEpaPm25Category: z.string().nullable(),
  grapApplicable: z.boolean(),
  grapStage: z.enum(['None', 'Stage I', 'Stage II', 'Stage III', 'Stage IV']),
  pm25Mean24hUgM3: z.number().min(0).nullable(),
  who2021GuidelineRatio: z.number().min(0).nullable(),
  validHoursCount: z.number().int().min(0),
  validPollutantCount: z.number().int().min(0),
  subIndices: z.record(z.string(), z.number().int().min(0).nullable()),
  unavailablePollutants: z.record(z.string(), z.literal('Not available from modelled feed')),
});

const ActionRecommendationSchema = z.object({
  actionId: ActionIdSchema,
  title: z.string().min(1),
  category: z.enum(['ventilation', 'filtration', 'source_control', 'commute', 'exposure']),
  costTier: z.enum(['zero_cost', 'low_cost', 'moderate_cost', 'capital']),
  iaqScenario: IaqScenarioSchema,
  impactDelta: ImpactDeltaSchema,
  guardPassed: z.literal(true),
});

const RejectedActionSchema = z.object({
  actionId: ActionIdSchema,
  title: z.string().min(1),
  rejectionReason: z.string().min(1),
});

export const DeterministicPlanSchema = z.object({
  planId: z.string().min(1),
  cityId: z.string().min(1),
  aqiSummary: AqiSummarySchema,
  routineWindows: z.array(RoutineWindowSchema),
  optimalVentilationWindow: RoutineWindowSchema.nullable(),
  baselineIaq: IaqScenarioSchema,
  projectedIaq: IaqScenarioSchema,
  impact: ImpactDeltaSchema,
  recommendedActions: z.array(ActionRecommendationSchema),
  rejectedActions: z.array(RejectedActionSchema),
});

export type DeterministicPlan = z.infer<typeof DeterministicPlanSchema>;

export const GeminiExplanationResponseSchema = z.object({
  headline: z.string().min(5).max(160),
  situationSummary: z.string().min(10).max(700),
  actionExplanations: z
    .array(
      z.object({
        actionId: ActionIdSchema,
        rationale: z.string().min(5).max(400),
        implementationTip: z.string().min(5).max(250),
      }),
    )
    .max(16),
  tradeoffNote: z.string().min(5).max(450),
  safetyDisclaimer: z.string().min(5).max(300),
});

export type GeminiExplanationResponse = z.infer<typeof GeminiExplanationResponseSchema>;
