import type {
  ActionId,
  GeminiExplanationResponse,
  HouseholdProfile,
  TelemetrySnapshot,
} from './schemas/index.js';

const VENT_TIERS = new Set(['leaky', 'standard', 'weatherstripped']);
const FUELS = new Set(['lpg', 'piped_gas', 'induction_grid', 'induction_solar', 'biomass']);
const SWEEP_METHODS = new Set(['dry_broom', 'damp_mop']);
const PURIFIERS = new Set(['none', 'hepa_150', 'cr_box_low_350', 'cr_box_med_681']);
const COMMUTE_MODES = new Set([
  'car_petrol',
  'carpool',
  'auto_rickshaw',
  'two_wheeler',
  'bus_ev',
  'metro',
  'walk_cycle_wfh',
]);
const ACTION_IDS = new Set<ActionId>([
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

function inRange(n: number, min: number, max: number): boolean {
  return Number.isFinite(n) && n >= min && n <= max;
}

function isIntInRange(n: number, min: number, max: number): boolean {
  return Number.isInteger(n) && n >= min && n <= max;
}

function validateOccupants(o: HouseholdProfile['occupants'], errors: string[]): void {
  const counts = [o.adults, o.children, o.elderly];
  if (!counts.every((n) => isIntInRange(n, 0, 20))) {
    errors.push('occupants: Counts must be whole numbers between 0 and 20.');
  } else if (o.adults + o.children + o.elderly < 1) {
    errors.push('occupants: At least one occupant is required.');
  }
}

function validateHome(h: HouseholdProfile['home'], errors: string[]): void {
  if (!inRange(h.roomVolumeM3, 10, 1000)) {
    errors.push('home.roomVolumeM3: Room volume must be between 10 and 1000 m3.');
  }
  const validEnums =
    VENT_TIERS.has(h.ventilationTier) &&
    FUELS.has(h.cookingFuel) &&
    SWEEP_METHODS.has(h.sweepingMethod) &&
    PURIFIERS.has(h.purifierType);
  if (!validEnums) errors.push('home: Invalid home configuration option.');
}

function validateCommute(c: HouseholdProfile['commute'], errors: string[]): void {
  const validHours = c.dailyHoursIndoors + c.dailyHoursInTransit + c.outdoorExerciseHours <= 24;
  if (!COMMUTE_MODES.has(c.mode) || !inRange(c.oneWayKm, 0, 150) || !validHours) {
    errors.push('commute: Invalid commute or 24-hour budget.');
  }
}

export function validateHouseholdProfileClient(
  candidate: HouseholdProfile,
): { ok: true; data: HouseholdProfile } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  if (!candidate.cityId.trim()) errors.push('cityId: City is required.');
  validateOccupants(candidate.occupants, errors);
  validateHome(candidate.home, errors);
  validateCommute(candidate.commute, errors);
  return errors.length === 0 ? { ok: true, data: candidate } : { ok: false, errors };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function parseTelemetrySnapshotClient(raw: unknown): TelemetrySnapshot | null {
  if (!isRecord(raw)) return null;
  const validMeta =
    typeof raw['cityId'] === 'string' &&
    typeof raw['cityName'] === 'string' &&
    typeof raw['isNcr'] === 'boolean';
  const validSource = raw['source'] === 'open_meteo' || raw['source'] === 'demo_offline';
  const validHourly = Array.isArray(raw['hourly']) && raw['hourly'].length > 0;
  return validMeta && validSource && validHourly ? (raw as unknown as TelemetrySnapshot) : null;
}

function hasValidActionList(items: unknown): boolean {
  if (!Array.isArray(items)) return false;
  return items.every(
    (item) => isRecord(item) && typeof item['actionId'] === 'string' && ACTION_IDS.has(item['actionId'] as ActionId),
  );
}

export function parseGeminiExplanationClient(raw: unknown): GeminiExplanationResponse | null {
  if (!isRecord(raw)) return null;
  const textKeys = ['headline', 'situationSummary', 'tradeoffNote', 'safetyDisclaimer'] as const;
  const hasStrings = textKeys.every((k) => typeof raw[k] === 'string');
  if (!hasStrings || !hasValidActionList(raw['actionExplanations'])) return null;
  return raw as unknown as GeminiExplanationResponse;
}
