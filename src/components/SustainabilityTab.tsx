import type { ReactElement } from 'react';
import type { DeterministicPlan } from '../lib/schemas/index.js';
import { SeverityIcon } from './Icons.js';

export function SustainabilityTab({ plan }: { readonly plan: DeterministicPlan }): ReactElement {
  const imp = plan.impact;
  const weeklyCommute = Math.round(imp.commuteCo2eSavedKgPerDay * 7 * 100) / 100;
  const weeklyPurifier = Math.round(imp.purifierElectricityCo2eKgPerDay * 7 * 100) / 100;
  const weeklyNet = Math.round(imp.netCo2eSavedKgPerDay * 7 * 100) / 100;
  const annualNet = Math.round(imp.netCo2eSavedKgPerDay * 365 * 10) / 10;
  const maxBar = Math.max(1, weeklyCommute, weeklyPurifier, Math.abs(weeklyNet));

  return (
    <div className="space-y-4">
      <article className="vg-surface-alt rounded-lg p-4">
        <h3 className="mb-2 text-base font-semibold">Net Weekly &amp; Annual CO2e Balance</h3>
        <svg role="img" aria-labelledby="co2-chart-title co2-chart-desc" viewBox="0 0 560 120" className="h-32 w-full">
          <title id="co2-chart-title">Weekly CO2e savings minus purifier electricity</title>
          <desc id="co2-chart-desc">
            Weekly commute savings {weeklyCommute} kg, purifier fan electricity {weeklyPurifier} kg, net saved {weeklyNet} kg CO2e.
          </desc>
          <text x="10" y="22" fill="currentColor" fontSize="12">Commute Saved ({weeklyCommute} kg/wk)</text>
          <rect x="10" y="28" width={Math.max(6, Math.round((weeklyCommute / maxBar) * 380))} height="14" fill="#16a34a" />
          <text x="10" y="60" fill="currentColor" fontSize="12">Purifier Grid Power ({weeklyPurifier} kg/wk)</text>
          <rect x="10" y="66" width={Math.max(6, Math.round((weeklyPurifier / maxBar) * 380))} height="14" fill="#d97706" />
          <text x="10" y="98" fill="currentColor" fontSize="12">Net CO2e Saved ({weeklyNet} kg/wk | {annualNet} kg/yr)</text>
          <rect x="10" y="104" width={Math.max(6, Math.round((Math.max(0, weeklyNet) / maxBar) * 380))} height="14" fill="#0284c7" />
        </svg>
        <table className="sr-only">
          <caption>Weekly and Annual Net Carbon Accounting</caption>
          <thead>
            <tr>
              <th scope="col">Metric</th>
              <th scope="col">Weekly (kg CO2e)</th>
              <th scope="col">Annualized (kg CO2e)</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>Commute Savings</td><td>{weeklyCommute}</td><td>{Math.round(imp.commuteCo2eSavedKgPerDay * 365 * 10) / 10}</td></tr>
            <tr><td>Purifier Grid Load (0.675 kg/kWh)</td><td>{weeklyPurifier}</td><td>{Math.round(imp.purifierElectricityCo2eKgPerDay * 365 * 10) / 10}</td></tr>
            <tr><td>True Net Saved</td><td>{weeklyNet}</td><td>{annualNet}</td></tr>
          </tbody>
        </table>
      </article>

      <article className="vg-badge-warn rounded-lg p-4">
        <div className="flex items-center gap-2">
          <SeverityIcon level="warn" />
          <h3 className="text-base font-semibold">LPG vs. Induction India-Grid Trade-Off</h3>
        </div>
        <p className="mt-2 text-sm">{imp.lpgVsInductionTradeoff.summary}</p>
      </article>

      <article className="vg-surface-alt rounded-lg p-4 text-sm">
        <h3 className="mb-2 text-base font-semibold">Transparent Scientific Methodology</h3>
        <ul className="vg-muted list-disc space-y-1 pl-5">
          <li><strong>CPCB NAQI:</strong> 0–500 scale requiring &gt;=16h valid data &amp; &gt;=3 pollutants (with PM2.5 or PM10); NH3 &amp; Pb unavailable from Open-Meteo/CAMS modelled feeds.</li>
          <li><strong>May 2024 US EPA PM2.5 AQI:</strong> Updated breakpoints (0–9.0, 9.1–35.4, 35.5–55.4, 55.5–125.4, 125.5–225.4, 225.5–325.4, 325.5+) and WHO 2021 24h limit (15 ug/m3).</li>
          <li><strong>IAQ &amp; CR Box:</strong> Steady-state single-zone mass balance with US EPA CR-Box CADRs (350/681 m3/h, Holder et al. 2022) and Berkeley Earth cigarette-equivalents (22 ug/m3 = 1/day).</li>
          <li><strong>Carbon Factors:</strong> India CEA v22.0 grid (0.675 kg CO2/kWh), rooftop solar PV (0.045 kg CO2/kWh), UK DESNZ 2026 / India fleet transport, IPCC LPG (2.983 kg CO2e/kg).</li>
        </ul>
      </article>
    </div>
  );
}
