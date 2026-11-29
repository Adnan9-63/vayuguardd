import type { HourlyTelemetryPoint, RoutineWindow } from '../schemas/index.js';

export interface InversionAnalysis {
  readonly windows: readonly RoutineWindow[];
  readonly inversionTrapWindows: readonly RoutineWindow[];
  readonly optimalVentilationWindow: RoutineWindow | null;
  readonly peakTrappedPm25UgM3: number;
  readonly minBoundaryLayerHeightM: number;
  readonly maxBoundaryLayerHeightM: number;
}

const TARGET_CO2_PPM = 1000;
const TRAP_PBL_THRESHOLD_M = 320;
const MODERATE_TRAP_PBL_M = 450;

interface ValidPoint {
  readonly index: number;
  readonly hour: number;
  readonly point: HourlyTelemetryPoint;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function extractHourFromIso(timeIso: string): number {
  const match = /T(\d{2}):/.exec(timeIso);
  if (!match?.[1]) {
    return 0;
  }
  const parsed = Number(match[1]);
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= 23 ? parsed : 0;
}

function collectValidPoints(hourly: readonly HourlyTelemetryPoint[]): ValidPoint[] {
  const result: ValidPoint[] = [];
  for (let i = 0; i < hourly.length; i += 1) {
    const point = hourly[i];
    if (
      point &&
      Number.isFinite(point.pm2_5) &&
      point.pm2_5 >= 0 &&
      Number.isFinite(point.boundaryLayerHeightM) &&
      point.boundaryLayerHeightM > 0
    ) {
      result.push({ index: i, hour: extractHourFromIso(point.timeIso), point });
    }
  }
  return result;
}

function isTrapPoint(point: HourlyTelemetryPoint, minPm25: number): boolean {
  const pbl = point.boundaryLayerHeightM;
  const pm25 = point.pm2_5;
  if (pbl <= TRAP_PBL_THRESHOLD_M && (pm25 >= 60 || pm25 >= minPm25 * 1.3)) {
    return true;
  }
  return pbl <= MODERATE_TRAP_PBL_M && pm25 >= Math.max(150, minPm25 * 1.25);
}

function summarizeWindow(
  slice: readonly ValidPoint[],
  kind: RoutineWindow['kind'],
  guidance: string,
): RoutineWindow {
  const first = slice[0];
  const last = slice[slice.length - 1];
  if (!first || !last) {
    throw new Error('Cannot summarize empty window');
  }
  const avgPm25 = slice.reduce((s, x) => s + x.point.pm2_5, 0) / slice.length;
  const avgPbl = slice.reduce((s, x) => s + x.point.boundaryLayerHeightM, 0) / slice.length;
  return {
    startIso: first.point.timeIso,
    endIso: last.point.timeIso,
    startHour: first.hour,
    endHour: last.hour,
    kind,
    avgPm25UgM3: round2(avgPm25),
    avgBoundaryLayerHeightM: round2(avgPbl),
    recommendedCo2TargetPpm: TARGET_CO2_PPM,
    guidance,
  };
}

function groupTrapWindows(points: readonly ValidPoint[], minPm25: number): RoutineWindow[] {
  const windows: RoutineWindow[] = [];
  const guidance =
    'Thermal inversion trap: seal exterior windows, operate indoor filtration, and keep exercise indoors.';
  let current: ValidPoint[] = [];
  for (const item of points) {
    if (isTrapPoint(item.point, minPm25)) {
      current.push(item);
    } else if (current.length > 0) {
      windows.push(summarizeWindow(current, 'inversion_trap', guidance));
      current = [];
    }
  }
  if (current.length > 0) {
    windows.push(summarizeWindow(current, 'inversion_trap', guidance));
  }
  return windows;
}

function dispersionScore(point: HourlyTelemetryPoint): number {
  return point.boundaryLayerHeightM / Math.max(point.pm2_5, 1);
}

function findOptimalVentilationWindow(points: readonly ValidPoint[]): RoutineWindow | null {
  if (points.length === 0) return null;
  const firstDay = points.slice(0, 24);
  const daytime = firstDay.filter((p) => p.hour >= 10 && p.hour <= 16);
  const pool = daytime.length > 0 ? daytime : firstDay;
  let bestIdx = 0;
  let bestScore = -1;
  for (let i = 0; i < pool.length; i += 1) {
    const candidate = pool[i];
    if (!candidate) continue;
    const score = dispersionScore(candidate.point);
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  const best = pool[bestIdx];
  if (!best) return null;
  const selected = pool.filter(
    (p, idx) =>
      Math.abs(idx - bestIdx) <= 1 &&
      dispersionScore(p.point) >= bestScore * 0.75 &&
      p.point.boundaryLayerHeightM >= MODERATE_TRAP_PBL_M,
  );
  const slice = selected.length > 0 ? selected : [best];
  const avgPm = slice.reduce((s, p) => s + p.point.pm2_5, 0) / slice.length;
  const guidance =
    avgPm > 150
      ? 'Brief 15-20 min midday pulsed cross-ventilation at peak dispersion to keep indoor CO2 < 1000 ppm, then seal and filter.'
      : 'Optimal midday convective dispersion window: cross-ventilate 30-45 min to keep indoor CO2 < 1000 ppm.';
  return summarizeWindow(slice, 'dispersion_ventilation', guidance);
}

export function analyzeThermalInversion(hourly: readonly HourlyTelemetryPoint[]): InversionAnalysis {
  const points = collectValidPoints(hourly);
  if (points.length === 0) {
    return {
      windows: [],
      inversionTrapWindows: [],
      optimalVentilationWindow: null,
      peakTrappedPm25UgM3: 0,
      minBoundaryLayerHeightM: 0,
      maxBoundaryLayerHeightM: 0,
    };
  }
  const pmValues = points.map((p) => p.point.pm2_5);
  const pblValues = points.map((p) => p.point.boundaryLayerHeightM);
  const minPm25 = Math.min(...pmValues);
  const inversionTrapWindows = groupTrapWindows(points, minPm25);
  const optimalVentilationWindow = findOptimalVentilationWindow(points);
  const windows = optimalVentilationWindow
    ? [...inversionTrapWindows, optimalVentilationWindow]
    : [...inversionTrapWindows];
  return {
    windows,
    inversionTrapWindows,
    optimalVentilationWindow,
    peakTrappedPm25UgM3: round2(Math.max(...pmValues)),
    minBoundaryLayerHeightM: round2(Math.min(...pblValues)),
    maxBoundaryLayerHeightM: round2(Math.max(...pblValues)),
  };
}
