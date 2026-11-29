import type { ActionId, HouseholdProfile } from '../schemas/index.js';

export interface CandidateSpec {
  readonly actionId: ActionId;
  readonly title: string;
  readonly category: 'ventilation' | 'filtration' | 'source_control' | 'commute' | 'exposure';
  readonly costTier: 'zero_cost' | 'low_cost' | 'moderate_cost' | 'capital';
  readonly requireMarginalCarbonZeroOrNegative: boolean;
  readonly isEligible: (p: HouseholdProfile, coutUgM3: number, hasTrap: boolean) => boolean;
  readonly apply: (p: HouseholdProfile) => HouseholdProfile;
}

const MOTORIZED_MODES = new Set([
  'car_petrol',
  'carpool',
  'auto_rickshaw',
  'two_wheeler',
  'bus_ev',
]);

export const PLANNER_CANDIDATES: readonly CandidateSpec[] = [
  {
    actionId: 'REPLACE_COIL_WITH_NET',
    title: 'Replace mosquito coil with treated bed net',
    category: 'source_control',
    costTier: 'low_cost',
    requireMarginalCarbonZeroOrNegative: true,
    isEligible: (p) => p.home.usesMosquitoCoil,
    apply: (p) => ({ ...p, home: { ...p.home, usesMosquitoCoil: false } }),
  },
  {
    actionId: 'CUT_INCENSE_SOURCE',
    title: 'Eliminate indoor incense burning',
    category: 'source_control',
    costTier: 'zero_cost',
    requireMarginalCarbonZeroOrNegative: true,
    isEligible: (p) => p.home.usesIncense,
    apply: (p) => ({ ...p, home: { ...p.home, usesIncense: false } }),
  },
  {
    actionId: 'DAMP_MICROFIBER_MOP',
    title: 'Switch from dry sweeping to damp microfiber mopping',
    category: 'source_control',
    costTier: 'zero_cost',
    requireMarginalCarbonZeroOrNegative: true,
    isEligible: (p) => p.home.sweepingMethod === 'dry_broom',
    apply: (p) => ({ ...p, home: { ...p.home, sweepingMethod: 'damp_mop' } }),
  },
  {
    actionId: 'USE_DUCTED_RANGE_HOOD',
    title: 'Run ducted kitchen range hood (>=75% cooking PM cut)',
    category: 'source_control',
    costTier: 'moderate_cost',
    requireMarginalCarbonZeroOrNegative: true,
    isEligible: (p) => !p.home.hasRangeHood,
    apply: (p) => ({ ...p, home: { ...p.home, hasRangeHood: true } }),
  },
  {
    actionId: 'MOVE_EXERCISE_INDOORS',
    title: 'Shift outdoor exercise indoors during inversion/high PM2.5',
    category: 'exposure',
    costTier: 'zero_cost',
    requireMarginalCarbonZeroOrNegative: true,
    isEligible: (p, cout, hasTrap) => p.commute.outdoorExerciseHours > 0 && (hasTrap || cout > 55),
    apply: (p) => ({
      ...p,
      commute: {
        ...p.commute,
        dailyHoursIndoors: p.commute.dailyHoursIndoors + p.commute.outdoorExerciseHours,
        outdoorExerciseHours: 0,
      },
    }),
  },
  {
    actionId: 'SHIFT_COMMUTE_TO_WFH_ACTIVE',
    title: 'Replace short motorized trips with WFH / walk / cycle',
    category: 'commute',
    costTier: 'zero_cost',
    requireMarginalCarbonZeroOrNegative: true,
    isEligible: (p) =>
      p.commute.oneWayKm > 0 &&
      p.commute.oneWayKm <= 3 &&
      p.commute.tripsPerDay > 0 &&
      MOTORIZED_MODES.has(p.commute.mode),
    apply: (p) => ({ ...p, commute: { ...p.commute, mode: 'walk_cycle_wfh' } }),
  },
  {
    actionId: 'SHIFT_COMMUTE_TO_METRO',
    title: 'Shift motorized commute to Metro rail',
    category: 'commute',
    costTier: 'zero_cost',
    requireMarginalCarbonZeroOrNegative: true,
    isEligible: (p) =>
      p.commute.oneWayKm > 3 &&
      p.commute.tripsPerDay > 0 &&
      MOTORIZED_MODES.has(p.commute.mode),
    apply: (p) => ({ ...p, commute: { ...p.commute, mode: 'metro' } }),
  },
  {
    actionId: 'SHIFT_COMMUTE_TO_EV_BUS',
    title: 'Shift private vehicle commute to electric bus',
    category: 'commute',
    costTier: 'zero_cost',
    requireMarginalCarbonZeroOrNegative: true,
    isEligible: (p) =>
      p.commute.oneWayKm > 0 &&
      p.commute.tripsPerDay > 0 &&
      ['car_petrol', 'carpool', 'auto_rickshaw', 'two_wheeler'].includes(p.commute.mode),
    apply: (p) => ({ ...p, commute: { ...p.commute, mode: 'bus_ev' } }),
  },
  {
    actionId: 'SWITCH_LPG_TO_INDUCTION_GRID',
    title: 'Switch LPG to India-grid induction (unpaired with solar)',
    category: 'source_control',
    costTier: 'moderate_cost',
    requireMarginalCarbonZeroOrNegative: true,
    isEligible: (p) => p.home.cookingFuel === 'lpg' || p.home.cookingFuel === 'piped_gas',
    apply: (p) => ({ ...p, home: { ...p.home, cookingFuel: 'induction_grid' } }),
  },
  {
    actionId: 'SWITCH_LPG_TO_INDUCTION_SOLAR',
    title: 'Switch cooking fuel to rooftop solar PV induction',
    category: 'source_control',
    costTier: 'capital',
    requireMarginalCarbonZeroOrNegative: true,
    isEligible: (p) => ['lpg', 'piped_gas', 'biomass'].includes(p.home.cookingFuel),
    apply: (p) => ({ ...p, home: { ...p.home, cookingFuel: 'induction_solar' } }),
  },
  {
    actionId: 'DEPLOY_CR_BOX_MED',
    title: 'Deploy EPA-tested Corsi-Rosenthal Box (medium 681 m3/h)',
    category: 'filtration',
    costTier: 'low_cost',
    requireMarginalCarbonZeroOrNegative: false,
    isEligible: (p, cout) => cout >= 90 && p.home.purifierType === 'none',
    apply: (p) => ({ ...p, home: { ...p.home, purifierType: 'cr_box_med_681' } }),
  },
  {
    actionId: 'DEPLOY_CR_BOX_LOW',
    title: 'Deploy EPA-tested Corsi-Rosenthal Box (low 350 m3/h)',
    category: 'filtration',
    costTier: 'low_cost',
    requireMarginalCarbonZeroOrNegative: false,
    isEligible: (p) => p.home.purifierType === 'none',
    apply: (p) => ({ ...p, home: { ...p.home, purifierType: 'cr_box_low_350' } }),
  },
  {
    actionId: 'DEPLOY_HEPA_150',
    title: 'Deploy portable HEPA purifier (150 m3/h)',
    category: 'filtration',
    costTier: 'moderate_cost',
    requireMarginalCarbonZeroOrNegative: false,
    isEligible: (p) => p.home.purifierType === 'none',
    apply: (p) => ({ ...p, home: { ...p.home, purifierType: 'hepa_150' } }),
  },
  {
    actionId: 'WEATHERSTRIP_ENVELOPE',
    title: 'Seal leaky doors/windows with weatherstripping',
    category: 'ventilation',
    costTier: 'low_cost',
    requireMarginalCarbonZeroOrNegative: true,
    isEligible: (p) => p.home.ventilationTier !== 'weatherstripped',
    apply: (p) => ({ ...p, home: { ...p.home, ventilationTier: 'weatherstripped' } }),
  },
  {
    actionId: 'SEAL_INVERSION_WINDOWS',
    title: 'Seal exterior windows during morning/evening thermal inversion',
    category: 'ventilation',
    costTier: 'zero_cost',
    requireMarginalCarbonZeroOrNegative: true,
    isEligible: (_p, _cout, hasTrap) => hasTrap,
    apply: (p) => p,
  },
  {
    actionId: 'MIDDAY_CO2_VENTILATION',
    title: 'Cross-ventilate in midday dispersion window (target CO2 < 1000 ppm)',
    category: 'ventilation',
    costTier: 'zero_cost',
    requireMarginalCarbonZeroOrNegative: true,
    isEligible: () => true,
    apply: (p) => p,
  },
];
