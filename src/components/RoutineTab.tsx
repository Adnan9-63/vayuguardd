import type { ReactElement } from 'react';
import type { DeterministicPlan, GeminiExplanationResponse } from '../lib/schemas/index.js';
import { SeverityIcon } from './Icons.js';

function RoutineWindowsSection({ plan }: { readonly plan: DeterministicPlan }): ReactElement {
  return (
    <article className="vg-surface-alt rounded-lg p-4">
      <h3 className="mb-2 text-base font-semibold">Time-Blocked Ventilation &amp; Inversion Routine</h3>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {plan.routineWindows.map((win) => (
          <div key={`${win.kind}-${win.startIso}`} className="vg-surface rounded-lg p-3">
            <div className="flex items-center justify-between gap-2">
              <strong className="text-sm">
                {String(win.startHour).padStart(2, '0')}:00 – {String(win.endHour).padStart(2, '0')}:00
              </strong>
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${win.kind === 'inversion_trap' ? 'vg-badge-danger' : 'vg-badge-good'}`}>
                <SeverityIcon level={win.kind === 'inversion_trap' ? 'danger' : 'good'} />
                {win.kind === 'inversion_trap' ? 'Seal Trap' : 'CO2 < 1000 ppm Window'}
              </span>
            </div>
            <p className="vg-muted mt-1 text-sm">{win.guidance}</p>
            <p className="vg-muted mt-1 text-xs">Avg PM2.5: {win.avgPm25UgM3} ug/m3 | Avg PBL: {win.avgBoundaryLayerHeightM} m</p>
          </div>
        ))}
      </div>
    </article>
  );
}

function ActionsSection({
  plan,
  explanation,
}: {
  readonly plan: DeterministicPlan;
  readonly explanation: GeminiExplanationResponse;
}): ReactElement {
  const noteByAction = new Map(explanation.actionExplanations.map((e) => [e.actionId, e]));
  return (
    <article className="vg-surface-alt rounded-lg p-4">
      <h3 className="mb-2 text-base font-semibold">Do-No-Harm Approved Actions</h3>
      <ul className="space-y-2">
        {plan.recommendedActions.map((act) => {
          const note = noteByAction.get(act.actionId);
          return (
            <li key={act.actionId} className="vg-surface rounded-lg p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-sm">{act.title}</strong>
                <span className="vg-muted text-xs font-medium">
                  Cin: {act.iaqScenario.cinUgM3} ug/m3 | Net CO2e saved: {act.impactDelta.netCo2eSavedKgPerDay} kg/day
                </span>
              </div>
              {note && <p className="vg-muted mt-1 text-sm">{note.rationale} {note.implementationTip}</p>}
            </li>
          );
        })}
      </ul>
      {plan.rejectedActions.length > 0 && (
        <div className="mt-3">
          <h4 className="text-sm font-semibold">Blocked by DoNoHarmGuard</h4>
          <ul className="mt-1 space-y-1">
            {plan.rejectedActions.map((rej) => (
              <li key={rej.actionId} className="vg-badge-warn rounded-md px-3 py-2 text-xs">
                <strong>{rej.actionId}:</strong> {rej.rejectionReason}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="vg-muted mt-3 text-xs">{explanation.safetyDisclaimer}</p>
    </article>
  );
}

export function RoutineTab({
  plan,
  explanation,
  explanationSource,
}: {
  readonly plan: DeterministicPlan;
  readonly explanation: GeminiExplanationResponse;
  readonly explanationSource: string;
}): ReactElement {
  return (
    <div className="space-y-4">
      <article className="vg-surface-alt rounded-lg p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold">{explanation.headline}</h3>
          <span className="vg-badge-good inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold">
            <SeverityIcon level="good" />
            Grounded ({explanationSource})
          </span>
        </div>
        <p className="vg-muted mt-2 text-sm">{explanation.situationSummary}</p>
      </article>
      <RoutineWindowsSection plan={plan} />
      <ActionsSection plan={plan} explanation={explanation} />
    </div>
  );
}
