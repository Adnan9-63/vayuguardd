import { useRef, useState, type KeyboardEvent, type ReactElement } from 'react';
import type { UiCopy } from '../lib/i18n.js';
import type {
  DeterministicPlan,
  GeminiExplanationResponse,
  HouseholdProfile,
  TelemetrySnapshot,
} from '../lib/schemas/index.js';
import { IndoorLabTab } from './IndoorLabTab.js';
import { OverviewTab } from './OverviewTab.js';
import { RoutineTab } from './RoutineTab.js';
import { SustainabilityTab } from './SustainabilityTab.js';

const TAB_KEYS = ['overview', 'routine', 'lab', 'sustainability'] as const;

function nextIndexForKey(key: string, current: number, total: number): number | null {
  if (key === 'ArrowRight') return (current + 1) % total;
  if (key === 'ArrowLeft') return (current - 1 + total) % total;
  if (key === 'Home') return 0;
  if (key === 'End') return total - 1;
  return null;
}

export function DashboardTabs({
  copy,
  profile,
  snapshot,
  plan,
  explanation,
  explanationSource,
}: {
  readonly copy: UiCopy;
  readonly profile: HouseholdProfile;
  readonly snapshot: TelemetrySnapshot;
  readonly plan: DeterministicPlan;
  readonly explanation: GeminiExplanationResponse;
  readonly explanationSource: string;
}): ReactElement {
  const [activeIndex, setActiveIndex] = useState(0);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  function handleTabKeyDown(e: KeyboardEvent<HTMLButtonElement>): void {
    const next = nextIndexForKey(e.key, activeIndex, TAB_KEYS.length);
    if (next === null) return;
    e.preventDefault();
    setActiveIndex(next);
    tabRefs.current[next]?.focus();
  }

  return (
    <section className="vg-surface rounded-xl p-4 shadow-sm">
      <div role="tablist" aria-label={copy.tabsLabel} className="mb-4 flex flex-wrap gap-2 border-b pb-3">
        {TAB_KEYS.map((key, idx) => {
          const isActive = idx === activeIndex;
          return (
            <button
              key={key}
              ref={(el) => { tabRefs.current[idx] = el; }}
              type="button"
              role="tab"
              id={`tab-${key}`}
              aria-selected={isActive}
              aria-controls={`panel-${key}`}
              tabIndex={isActive ? 0 : -1}
              onKeyDown={handleTabKeyDown}
              onClick={() => { setActiveIndex(idx); }}
              className={`min-h-11 min-w-11 rounded-lg px-4 py-2 text-sm font-semibold ${isActive ? 'vg-btn-primary' : 'vg-surface-alt'}`}
            >
              {copy.tabs[idx]}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`panel-${TAB_KEYS[activeIndex] ?? 'overview'}`} aria-labelledby={`tab-${TAB_KEYS[activeIndex] ?? 'overview'}`}>
        {activeIndex === 0 && <OverviewTab plan={plan} snapshot={snapshot} />}
        {activeIndex === 1 && <RoutineTab plan={plan} explanation={explanation} explanationSource={explanationSource} />}
        {activeIndex === 2 && <IndoorLabTab profile={profile} plan={plan} />}
        {activeIndex === 3 && <SustainabilityTab plan={plan} />}
      </div>
    </section>
  );
}
