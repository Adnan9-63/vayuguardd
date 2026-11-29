import { useState, type ReactElement } from 'react';
import { evaluateIaqScenario } from '../lib/engine/iaq.js';
import { computeImpactDelta } from '../lib/engine/impact.js';
import type { DeterministicPlan, HouseholdProfile } from '../lib/schemas/index.js';

function LabControls({
  simHome,
  setSimHome,
}: {
  readonly simHome: HouseholdProfile['home'];
  readonly setSimHome: (updater: (prev: HouseholdProfile['home']) => HouseholdProfile['home']) => void;
}): ReactElement {
  return (
    <div className="vg-surface-alt grid grid-cols-1 gap-3 rounded-lg p-4 sm:grid-cols-2 lg:grid-cols-4">
      <label htmlFor="lab-purifier" className="flex flex-col gap-1 text-sm font-medium">
        Simulated Filtration (CADR)
        <select
          id="lab-purifier"
          value={simHome.purifierType}
          onChange={(e) => { setSimHome((s) => ({ ...s, purifierType: e.target.value as HouseholdProfile['home']['purifierType'] })); }}
          className="vg-surface min-h-11 rounded-lg px-3 py-2"
        >
          <option value="none">None (0 m3/h)</option>
          <option value="hepa_150">HEPA (150 m3/h)</option>
          <option value="cr_box_low_350">CR Box Low (350 m3/h)</option>
          <option value="cr_box_med_681">CR Box Med (681 m3/h)</option>
        </select>
      </label>
      <label htmlFor="lab-envelope" className="flex flex-col gap-1 text-sm font-medium">
        Simulated Envelope Tightness
        <select
          id="lab-envelope"
          value={simHome.ventilationTier}
          onChange={(e) => { setSimHome((s) => ({ ...s, ventilationTier: e.target.value as HouseholdProfile['home']['ventilationTier'] })); }}
          className="vg-surface min-h-11 rounded-lg px-3 py-2"
        >
          <option value="leaky">Leaky</option>
          <option value="standard">Standard</option>
          <option value="weatherstripped">Weatherstripped</option>
        </select>
      </label>
      <label htmlFor="lab-hood" className="flex min-h-11 items-center gap-2 text-sm font-medium">
        <input id="lab-hood" type="checkbox" checked={simHome.hasRangeHood} onChange={(e) => { setSimHome((s) => ({ ...s, hasRangeHood: e.target.checked })); }} className="h-5 w-5" />
        Simulated Ducted Range Hood (&gt;=75% cut)
      </label>
      <label htmlFor="lab-coil" className="flex min-h-11 items-center gap-2 text-sm font-medium">
        <input id="lab-coil" type="checkbox" checked={!simHome.usesMosquitoCoil} onChange={(e) => { setSimHome((s) => ({ ...s, usesMosquitoCoil: !e.target.checked })); }} className="h-5 w-5" />
        Simulated Bed Net Instead of Coil
      </label>
    </div>
  );
}

export function IndoorLabTab({ profile, plan }: { readonly profile: HouseholdProfile; readonly plan: DeterministicPlan }): ReactElement {
  const [simHome, setSimHome] = useState<HouseholdProfile['home']>(profile.home);
  const cout = plan.baselineIaq.coutUgM3;
  const simScenario = evaluateIaqScenario('lab', 'Lab Simulation', simHome, cout);
  const simImpact = computeImpactDelta(profile, { ...profile, home: simHome }, plan.baselineIaq.cinUgM3, simScenario.cinUgM3, cout);
  const maxBar = Math.max(10, plan.baselineIaq.cinUgM3, simScenario.cinUgM3, cout);
  const baseWidth = Math.max(8, Math.round((plan.baselineIaq.cinUgM3 / maxBar) * 420));
  const simWidth = Math.max(8, Math.round((simScenario.cinUgM3 / maxBar) * 420));

  return (
    <div className="space-y-4">
      <LabControls simHome={simHome} setSimHome={setSimHome} />
      <article className="vg-surface-alt rounded-lg p-4">
        <h3 className="mb-2 text-base font-semibold">Single-Zone Mass-Balance Indoor PM2.5 Reduction</h3>
        <svg role="img" aria-labelledby="iaq-chart-title iaq-chart-desc" viewBox="0 0 560 110" className="h-28 w-full">
          <title id="iaq-chart-title">Baseline vs Simulated Indoor PM2.5 Comparison</title>
          <desc id="iaq-chart-desc">
            Baseline indoor PM2.5 is {plan.baselineIaq.cinUgM3} ug/m3; simulated scenario is {simScenario.cinUgM3} ug/m3.
          </desc>
          <text x="10" y="28" fill="currentColor" fontSize="13">Baseline ({plan.baselineIaq.cinUgM3} ug/m3)</text>
          <rect x="10" y="36" width={baseWidth} height="18" rx="3" fill="#dc2626" />
          <text x="10" y="76" fill="currentColor" fontSize="13">Simulated ({simScenario.cinUgM3} ug/m3)</text>
          <rect x="10" y="84" width={simWidth} height="18" rx="3" fill="#16a34a" />
        </svg>
        <p className="vg-muted mt-2 text-sm">
          Inhaled PM2.5 dose: <strong>{simImpact.baselineDailyInhaledUg}</strong> -&gt;{' '}
          <strong>{simImpact.projectedDailyInhaledUg} ug/day</strong> | Cigarette-eq:{' '}
          <strong>{simImpact.baselineCigaretteEqPerDay}</strong> -&gt;{' '}
          <strong>{simImpact.projectedCigaretteEqPerDay} /day</strong>
        </p>
        <p className="vg-muted mt-1 text-xs">{simImpact.mortalityRiskDisclosure}</p>
        <table className="sr-only">
          <caption>Indoor Air Lab Mass Balance Comparison</caption>
          <thead>
            <tr><th scope="col">Scenario</th><th scope="col">Indoor PM2.5 (ug/m3)</th><th scope="col">CADR (m3/h)</th><th scope="col">Inhaled Dose (ug/day)</th></tr>
          </thead>
          <tbody>
            <tr><td>Baseline</td><td>{plan.baselineIaq.cinUgM3}</td><td>{plan.baselineIaq.cadrM3PerH}</td><td>{simImpact.baselineDailyInhaledUg}</td></tr>
            <tr><td>Simulated</td><td>{simScenario.cinUgM3}</td><td>{simScenario.cadrM3PerH}</td><td>{simImpact.projectedDailyInhaledUg}</td></tr>
          </tbody>
        </table>
      </article>
    </div>
  );
}
