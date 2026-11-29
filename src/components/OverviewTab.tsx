import type { ReactElement } from 'react';
import type { DeterministicPlan, TelemetrySnapshot } from '../lib/schemas/index.js';
import { SeverityIcon } from './Icons.js';

function getSeverityLevel(aqi: number): 'good' | 'warn' | 'danger' {
  if (aqi <= 100) return 'good';
  if (aqi <= 200) return 'warn';
  return 'danger';
}

function getBadgeClass(level: 'good' | 'warn' | 'danger'): string {
  if (level === 'good') return 'vg-badge-good';
  if (level === 'warn') return 'vg-badge-warn';
  return 'vg-badge-danger';
}

function DualAqiCards({ plan }: { readonly plan: DeterministicPlan }): ReactElement {
  const aqi = plan.aqiSummary;
  const cpcbLevel = getSeverityLevel(aqi.primaryAqi);
  const epaVal = aqi.usEpaPm25Aqi ?? 0;
  const epaLevel = getSeverityLevel(epaVal);
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <article className="vg-surface-alt rounded-lg p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold">Indian CPCB NAQI ({aqi.standardUsed})</h3>
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${getBadgeClass(cpcbLevel)}`}>
            <SeverityIcon level={cpcbLevel} />
            {aqi.primaryCategory} ({aqi.primaryAqi})
          </span>
        </div>
        <p className="vg-muted mt-2 text-sm">
          Dominant: <strong>{aqi.dominantPollutant.toUpperCase()}</strong> | Delhi-NCR GRAP:{' '}
          <strong>{aqi.grapApplicable ? aqi.grapStage : 'Not applicable (Non-NCR)'}</strong>
        </p>
        <p className="vg-muted mt-1 text-xs">
          NH3 &amp; Pb: Not available from modelled feed ({aqi.validHoursCount}h valid, {aqi.validPollutantCount} pollutants).
        </p>
      </article>
      <article className="vg-surface-alt rounded-lg p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold">May 2024 US EPA PM2.5 AQI</h3>
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${getBadgeClass(epaLevel)}`}>
            <SeverityIcon level={epaLevel} />
            {aqi.usEpaPm25Category ?? 'Unavailable'} ({epaVal})
          </span>
        </div>
        <p className="vg-muted mt-2 text-sm">
          24h Mean PM2.5: <strong>{aqi.pm25Mean24hUgM3 ?? 0} ug/m3</strong> | WHO 2021 Ratio:{' '}
          <strong>{aqi.who2021GuidelineRatio ?? 0}x</strong> (15 ug/m3 limit)
        </p>
        {aqi.fallbackReason && <p className="vg-muted mt-1 text-xs">Fallback note: {aqi.fallbackReason}</p>}
      </article>
    </div>
  );
}

function InversionChartSection({ snapshot }: { readonly snapshot: TelemetrySnapshot }): ReactElement {
  const hours24 = snapshot.hourly.slice(0, 24);
  const maxPm = Math.max(100, ...hours24.map((h) => h.pm2_5));
  return (
    <article className="vg-surface-alt rounded-lg p-4">
      <h3 className="mb-2 text-base font-semibold">24-Hour PM2.5 &amp; Thermal Inversion Profile ({snapshot.cityName})</h3>
      <svg role="img" aria-labelledby="inv-chart-title inv-chart-desc" viewBox="0 0 600 180" className="h-44 w-full">
        <title id="inv-chart-title">24-hour outdoor PM2.5 and boundary-layer height chart</title>
        <desc id="inv-chart-desc">
          Hourly PM2.5 bars with planetary boundary layer height overlay showing morning/evening inversion traps and midday convective dispersion.
        </desc>
        {hours24.map((pt, idx) => {
          const barH = Math.max(4, Math.round((pt.pm2_5 / maxPm) * 130));
          return (
            <rect key={pt.timeIso} x={16 + idx * 24} y={150 - barH} width={18} height={barH} rx={2} fill={pt.boundaryLayerHeightM <= 320 ? '#dc2626' : '#0284c7'} />
          );
        })}
        <polyline
          fill="none" stroke="#ca8a04" strokeWidth={3}
          points={hours24.map((pt, idx) => `${String(25 + idx * 24)},${String(150 - Math.min(135, Math.round((pt.boundaryLayerHeightM / 1500) * 135)))}`).join(' ')}
        />
      </svg>
      <p className="vg-muted mt-1 text-xs">
        Red bars indicate thermal inversion trap hours (PBL &lt;= 320 m); blue bars indicate convective dispersion; gold line tracks PBL height (m).
      </p>
      <table className="sr-only">
        <caption>24-hour PM2.5 concentration and boundary-layer height for {snapshot.cityName}</caption>
        <thead>
          <tr><th scope="col">Time</th><th scope="col">PM2.5 (ug/m3)</th><th scope="col">Boundary Layer Height (m)</th></tr>
        </thead>
        <tbody>
          {hours24.map((pt) => (
            <tr key={pt.timeIso}><td>{pt.timeIso}</td><td>{pt.pm2_5}</td><td>{pt.boundaryLayerHeightM}</td></tr>
          ))}
        </tbody>
      </table>
    </article>
  );
}

export function OverviewTab({ plan, snapshot }: { readonly plan: DeterministicPlan; readonly snapshot: TelemetrySnapshot }): ReactElement {
  return (
    <div className="space-y-4">
      <DualAqiCards plan={plan} />
      <InversionChartSection snapshot={snapshot} />
    </div>
  );
}
