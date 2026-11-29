import type {
  DeterministicPlan,
  HouseholdProfile,
  IaqScenario,
  ImpactDelta,
  TelemetrySnapshot,
} from '../schemas/index.js';
import { PLANNER_CANDIDATES, type CandidateSpec } from './actions.js';
import { evaluateTelemetryAqi } from './aqi.js';
import { evaluateIaqScenario } from './iaq.js';
import { computeImpactDelta } from './impact.js';
import { analyzeThermalInversion } from './inversion.js';

export type DoNoHarmResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: string };

export function doNoHarmGuard(delta: ImpactDelta): DoNoHarmResult {
  if (delta.sensitiveMemberMaxDeltaUg > 0) {
    return {
      ok: false,
      reason: 'Rejected by DoNoHarmGuard: increases inhaled PM2.5 dose for sensitive household member(s).',
    };
  }
  if (delta.netCo2eDeltaKgPerDay > 0) {
    return {
      ok: false,
      reason:
        'Rejected by DoNoHarmGuard: increases household net CO2e emissions (requires rooftop solar PV or commute carbon offset).',
    };
  }
  return { ok: true };
}

function buildDeterministicPlanId(profile: HouseholdProfile, snapshot: TelemetrySnapshot): string {
  const sig = `${snapshot.cityId}-${profile.home.cookingFuel}-${profile.home.purifierType}-${profile.commute.mode}-${String(snapshot.hourly.length)}`;
  let hash = 2166136261;
  for (let i = 0; i < sig.length; i += 1) {
    hash ^= sig.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `plan_${snapshot.cityId}_${(hash >>> 0).toString(16)}`;
}

interface StepOutcome {
  readonly nextProfile: HouseholdProfile;
  readonly nextIaq: IaqScenario;
  readonly cumDelta: ImpactDelta;
  readonly guard: DoNoHarmResult;
}

function evaluateCandidateStep(
  spec: CandidateSpec,
  baseline: HouseholdProfile,
  current: HouseholdProfile,
  baseCin: number,
  currentCin: number,
  coutUgM3: number,
): StepOutcome {
  const nextProfile = spec.apply(current);
  const nextIaq = evaluateIaqScenario(spec.actionId, spec.title, nextProfile.home, coutUgM3);
  const stepDelta = computeImpactDelta(current, nextProfile, currentCin, nextIaq.cinUgM3, coutUgM3);
  const cumDelta = computeImpactDelta(baseline, nextProfile, baseCin, nextIaq.cinUgM3, coutUgM3);
  const doseCheck = doNoHarmGuard({ ...cumDelta, sensitiveMemberMaxDeltaUg: stepDelta.sensitiveMemberMaxDeltaUg });
  if (!doseCheck.ok) {
    return { nextProfile, nextIaq, cumDelta, guard: doseCheck };
  }
  if (spec.requireMarginalCarbonZeroOrNegative && stepDelta.netCo2eDeltaKgPerDay > 0) {
    return { nextProfile, nextIaq, cumDelta, guard: doNoHarmGuard(stepDelta) };
  }
  return { nextProfile, nextIaq, cumDelta, guard: doNoHarmGuard(cumDelta) };
}

export function buildDeterministicPlan(
  profile: HouseholdProfile,
  snapshot: TelemetrySnapshot,
): DeterministicPlan {
  const aqiSummary = evaluateTelemetryAqi(snapshot);
  const inversion = analyzeThermalInversion(snapshot.hourly);
  const coutUgM3 = aqiSummary.pm25Mean24hUgM3 ?? snapshot.hourly[0]?.pm2_5 ?? 0;
  const baselineIaq = evaluateIaqScenario('baseline', 'Current Baseline', profile.home, coutUgM3);
  const recommendedActions: DeterministicPlan['recommendedActions'] = [];
  const rejectedActions: DeterministicPlan['rejectedActions'] = [];
  let current = profile;
  let currentIaq = baselineIaq;
  const hasTrap = inversion.inversionTrapWindows.length > 0;
  for (const spec of PLANNER_CANDIDATES) {
    if (!spec.isEligible(current, coutUgM3, hasTrap)) continue;
    const step = evaluateCandidateStep(spec, profile, current, baselineIaq.cinUgM3, currentIaq.cinUgM3, coutUgM3);
    if (!step.guard.ok) {
      rejectedActions.push({ actionId: spec.actionId, title: spec.title, rejectionReason: step.guard.reason });
      continue;
    }
    current = step.nextProfile;
    currentIaq = step.nextIaq;
    recommendedActions.push({
      actionId: spec.actionId,
      title: spec.title,
      category: spec.category,
      costTier: spec.costTier,
      iaqScenario: currentIaq,
      impactDelta: step.cumDelta,
      guardPassed: true,
    });
  }
  return {
    planId: buildDeterministicPlanId(profile, snapshot),
    cityId: snapshot.cityId,
    aqiSummary,
    routineWindows: [...inversion.windows],
    optimalVentilationWindow: inversion.optimalVentilationWindow,
    baselineIaq,
    projectedIaq: currentIaq,
    impact: computeImpactDelta(profile, current, baselineIaq.cinUgM3, currentIaq.cinUgM3, coutUgM3),
    recommendedActions,
    rejectedActions,
  };
}
