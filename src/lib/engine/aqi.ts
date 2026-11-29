import type { DeterministicPlan, HourlyTelemetryPoint, TelemetrySnapshot } from '../schemas/index.js';
import {
  CPCB_BREAKPOINTS,
  US_EPA_2024_PM25_BREAKPOINTS,
  type Breakpoint,
  type CpcbPollutantKey,
} from './breakpoints.js';

export type AqiComputationResult = DeterministicPlan['aqiSummary'];
export type GrapStage = AqiComputationResult['grapStage'];

const WHO_2021_PM25_GUIDELINE = 15;
const CPCB_MIN_HOURS = 16;
const CPCB_MIN_POLLUTANTS = 3;
const UNAVAILABLE_LABEL = 'Not available from modelled feed' as const;

export function convertCoUgToMg(coUgM3: number): number | null {
  return Number.isFinite(coUgM3) && coUgM3 >= 0 ? coUgM3 / 1000 : null;
}

function interpolateLinear(conc: number, bp: Breakpoint): number {
  const span = bp.bpHi - bp.bpLo;
  return span <= 0 ? bp.iLo : ((bp.iHi - bp.iLo) / span) * (conc - bp.bpLo) + bp.iLo;
}

export function computeCpcbSubIndex(pollutant: CpcbPollutantKey, concentration: number): number | null {
  if (!Number.isFinite(concentration) || concentration < 0) return null;
  for (const bp of CPCB_BREAKPOINTS[pollutant]) {
    if (concentration <= bp.bpHi) {
      return Math.min(500, Math.max(0, Math.round(interpolateLinear(concentration, bp))));
    }
  }
  return 500;
}

export function computeUsEpa2024Pm25Aqi(pm25UgM3: number): { aqi: number; category: string } | null {
  if (!Number.isFinite(pm25UgM3) || pm25UgM3 < 0) return null;
  const truncated = Math.floor(pm25UgM3 * 10 + 1e-9) / 10;
  for (const bp of US_EPA_2024_PM25_BREAKPOINTS) {
    if (truncated <= bp.bpHi) {
      return { aqi: Math.round(interpolateLinear(truncated, bp)), category: bp.category };
    }
  }
  const top = US_EPA_2024_PM25_BREAKPOINTS[6];
  return top ? { aqi: Math.min(999, Math.round(interpolateLinear(truncated, top))), category: top.category } : null;
}

export function getCpcbCategory(aqi: number): string {
  if (aqi <= 50) return 'Good';
  if (aqi <= 100) return 'Satisfactory';
  if (aqi <= 200) return 'Moderate';
  if (aqi <= 300) return 'Poor';
  if (aqi <= 400) return 'Very Poor';
  return 'Severe';
}

export function getDelhiGrapStage(aqi: number, isNcr: boolean): GrapStage {
  if (!isNcr || !Number.isFinite(aqi) || aqi <= 200) return 'None';
  if (aqi <= 300) return 'Stage I';
  if (aqi <= 400) return 'Stage II';
  if (aqi <= 450) return 'Stage III';
  return 'Stage IV';
}

function isNonNegFinite(v: number): boolean {
  return Number.isFinite(v) && v >= 0;
}

function meanValid(values: readonly number[]): number | null {
  const valid = values.filter(isNonNegFinite);
  return valid.length === 0 ? null : valid.reduce((sum, v) => sum + v, 0) / valid.length;
}

function max8hRollingMean(values: readonly number[]): number | null {
  const valid = values.filter(isNonNegFinite);
  if (valid.length === 0) return null;
  const windowSize = Math.min(8, valid.length);
  let maxAvg = 0;
  for (let i = 0; i <= valid.length - windowSize; i += 1) {
    let sum = 0;
    for (let j = 0; j < windowSize; j += 1) sum += valid[i + j] ?? 0;
    maxAvg = Math.max(maxAvg, sum / windowSize);
  }
  return maxAvg;
}

function buildSubIndices(window24h: readonly HourlyTelemetryPoint[]): {
  pm25Mean: number | null;
  subIndices: Record<CpcbPollutantKey, number | null>;
} {
  const pm25Mean = meanValid(window24h.map((h) => h.pm2_5));
  const coMg = window24h.map((h) => convertCoUgToMg(h.coUgM3)).filter((v): v is number => v !== null);
  const concentrations: Record<CpcbPollutantKey, number | null> = {
    pm2_5: pm25Mean,
    pm10: meanValid(window24h.map((h) => h.pm10)),
    no2: meanValid(window24h.map((h) => h.no2)),
    so2: meanValid(window24h.map((h) => h.so2)),
    o3: max8hRollingMean(window24h.map((h) => h.o3)),
    co: max8hRollingMean(coMg),
  };
  const subIndices: Record<CpcbPollutantKey, number | null> = {
    pm2_5: null, pm10: null, no2: null, so2: null, o3: null, co: null,
  };
  for (const key of Object.keys(subIndices) as CpcbPollutantKey[]) {
    const val = concentrations[key];
    if (val !== null) subIndices[key] = computeCpcbSubIndex(key, val);
  }
  return { pm25Mean, subIndices };
}

function summarizeSubIndices(subIndices: Record<CpcbPollutantKey, number | null>): {
  aqi: number;
  pollutant: string;
  validCount: number;
  hasPm: boolean;
} {
  let maxAqi = 0;
  let dominant = 'pm2_5';
  let validCount = 0;
  for (const [key, value] of Object.entries(subIndices)) {
    if (value !== null) {
      validCount += 1;
      if (value >= maxAqi) {
        maxAqi = value;
        dominant = key;
      }
    }
  }
  return { aqi: maxAqi, pollutant: dominant, validCount, hasPm: subIndices.pm2_5 !== null || subIndices.pm10 !== null };
}

function resolveFallbackReason(hours: number, count: number, hasPm: boolean): string | null {
  if (hours < CPCB_MIN_HOURS) {
    return `Insufficient hourly telemetry (${String(hours)}h < ${String(CPCB_MIN_HOURS)}h CPCB rule)`;
  }
  if (!hasPm || count < CPCB_MIN_POLLUTANTS) {
    return `Insufficient CPCB pollutants (${String(count)} < 3 or missing PM2.5/PM10)`;
  }
  return null;
}

function formatPm25Stats(pm25Mean: number | null): {
  pm25Mean24hUgM3: number | null;
  who2021GuidelineRatio: number | null;
} {
  if (pm25Mean === null) return { pm25Mean24hUgM3: null, who2021GuidelineRatio: null };
  const rounded = Math.round(pm25Mean * 100) / 100;
  return {
    pm25Mean24hUgM3: rounded,
    who2021GuidelineRatio: Math.round((rounded / WHO_2021_PM25_GUIDELINE) * 100) / 100,
  };
}

function resolvePrimaryOutcome(
  fallbackReason: string | null,
  aqi: number,
  pollutant: string,
  epa: { aqi: number; category: string } | null,
): Pick<AqiComputationResult, 'standardUsed' | 'primaryAqi' | 'primaryCategory' | 'dominantPollutant'> {
  if (fallbackReason !== null && epa !== null) {
    return {
      standardUsed: 'US_EPA_2024_FALLBACK',
      primaryAqi: epa.aqi,
      primaryCategory: epa.category,
      dominantPollutant: 'pm2_5',
    };
  }
  return {
    standardUsed: 'CPCB_NAQI',
    primaryAqi: aqi,
    primaryCategory: getCpcbCategory(aqi),
    dominantPollutant: pollutant,
  };
}

export function evaluateTelemetryAqi(snapshot: TelemetrySnapshot): AqiComputationResult {
  const window24h = snapshot.hourly.slice(0, 24);
  const validHoursCount = window24h.filter((h) =>
    [h.pm2_5, h.pm10, h.no2, h.so2, h.o3, h.coUgM3].some(isNonNegFinite),
  ).length;
  const { pm25Mean, subIndices } = buildSubIndices(window24h);
  const { aqi, pollutant, validCount, hasPm } = summarizeSubIndices(subIndices);
  const fallbackReason = resolveFallbackReason(validHoursCount, validCount, hasPm);
  const epa = pm25Mean === null ? null : computeUsEpa2024Pm25Aqi(pm25Mean);
  return {
    ...resolvePrimaryOutcome(fallbackReason, aqi, pollutant, epa),
    fallbackReason,
    usEpaPm25Aqi: epa?.aqi ?? null,
    usEpaPm25Category: epa?.category ?? null,
    grapApplicable: snapshot.isNcr,
    grapStage: getDelhiGrapStage(aqi, snapshot.isNcr),
    ...formatPm25Stats(pm25Mean),
    validHoursCount,
    validPollutantCount: validCount,
    subIndices,
    unavailablePollutants: { nh3: UNAVAILABLE_LABEL, pb: UNAVAILABLE_LABEL },
  };
}
