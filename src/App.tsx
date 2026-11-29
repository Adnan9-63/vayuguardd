import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { DashboardTabs } from './components/DashboardTabs.js';
import { ProfileControls } from './components/ProfileControls.js';
import { parseGeminiExplanationClient, parseTelemetrySnapshotClient } from './lib/clientValidate.js';
import { buildDemoTelemetry } from './lib/engine/cities.js';
import { buildDeterministicPlan } from './lib/engine/planner.js';
import { getUiCopy, type UiCopy, type UiLang } from './lib/i18n.js';
import type {
  DeterministicPlan,
  GeminiExplanationResponse,
  HouseholdProfile,
  TelemetrySnapshot,
} from './lib/schemas/index.js';

const DEFAULT_PROFILE: HouseholdProfile = {
  cityId: 'delhi',
  occupants: { adults: 2, children: 1, elderly: 0, respiratoryRisk: true, pregnant: false },
  home: {
    roomVolumeM3: 60, ventilationTier: 'standard', cookingFuel: 'lpg', hasRangeHood: false,
    usesMosquitoCoil: false, usesIncense: false, sweepingMethod: 'dry_broom', purifierType: 'none',
  },
  commute: {
    mode: 'car_petrol', oneWayKm: 10, tripsPerDay: 2, outdoorExerciseHours: 1,
    dailyHoursIndoors: 21, dailyHoursInTransit: 2,
  },
};

function makeLocalBackupExplanation(plan: DeterministicPlan): GeminiExplanationResponse {
  return {
    headline: `${plan.aqiSummary.primaryCategory} air quality in ${plan.cityId}: AQI ${String(plan.aqiSummary.primaryAqi)}`,
    situationSummary: `Indoor PM2.5 reduces from ${String(plan.baselineIaq.cinUgM3)} to ${String(plan.projectedIaq.cinUgM3)} ug/m3 with ${String(plan.impact.netCo2eSavedKgPerDay)} kg CO2e/day saved.`,
    actionExplanations: plan.recommendedActions.slice(0, 6).map((a) => ({
      actionId: a.actionId,
      rationale: `${a.title} achieves ${String(a.iaqScenario.cinUgM3)} ug/m3 indoor PM2.5.`,
      implementationTip: `Category: ${a.category}.`,
    })),
    tradeoffNote: plan.impact.lpgVsInductionTradeoff.summary,
    safetyDisclaimer: plan.impact.mortalityRiskDisclosure,
  };
}

async function fetchLivePlanAndTelemetry(profile: HouseholdProfile): Promise<{
  snapshot: TelemetrySnapshot;
  apiExplanation: { explanation: GeminiExplanationResponse; source: string } | null;
  status: string;
}> {
  try {
    let snapshot = buildDemoTelemetry(profile.cityId, 48);
    const tRes = await fetch(`/api/telemetry?cityId=${encodeURIComponent(profile.cityId)}&mode=live`);
    if (tRes.ok) {
      const parsedSnap = parseTelemetrySnapshotClient(await tRes.json());
      if (parsedSnap) snapshot = parsedSnap;
    }
    let apiExplanation: { explanation: GeminiExplanationResponse; source: string } | null = null;
    const pRes = await fetch('/api/plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile, mode: 'live' }),
    });
    if (pRes.ok) {
      const raw = (await pRes.json()) as { explanation?: unknown; explanationMeta?: { source?: string } };
      const parsedExp = parseGeminiExplanationClient(raw.explanation);
      if (parsedExp) {
        apiExplanation = { explanation: parsedExp, source: raw.explanationMeta?.source ?? 'api' };
      }
    }
    return { snapshot, apiExplanation, status: `Updated live analysis for ${snapshot.cityName}.` };
  } catch {
    const fallback = buildDemoTelemetry(profile.cityId, 48);
    return {
      snapshot: fallback,
      apiExplanation: null,
      status: `Live feed unreachable; switched to offline Demo Mode for ${fallback.cityName}.`,
    };
  }
}

function AppHeader({
  copy,
  theme,
  lang,
  onToggleTheme,
  onToggleLang,
}: {
  readonly copy: UiCopy;
  readonly theme: 'light' | 'dark';
  readonly lang: UiLang;
  readonly onToggleTheme: () => void;
  readonly onToggleLang: () => void;
}): ReactElement {
  return (
    <header className="vg-surface border-b px-4 py-4">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{copy.appTitle}</h1>
          <p className="vg-muted text-sm">{copy.subtitle}</p>
        </div>
        <nav aria-label="Display preferences" className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={theme === 'dark'} onClick={onToggleTheme} className="vg-surface-alt min-h-11 min-w-11 rounded-lg px-4 py-2 text-sm font-medium">
            {theme === 'light' ? copy.darkTheme : copy.lightTheme}
          </button>
          <button type="button" aria-pressed={lang === 'hi'} onClick={onToggleLang} className="vg-surface-alt min-h-11 min-w-11 rounded-lg px-4 py-2 text-sm font-medium">
            {copy.switchLang}
          </button>
        </nav>
      </div>
    </header>
  );
}

export function App({ initialMode = 'demo' }: { readonly initialMode?: 'live' | 'demo' }): ReactElement {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [lang, setLang] = useState<UiLang>('en');
  const [dataMode, setDataMode] = useState<'live' | 'demo'>(initialMode);
  const [profile, setProfile] = useState<HouseholdProfile>(DEFAULT_PROFILE);
  const [snapshot, setSnapshot] = useState<TelemetrySnapshot>(() => buildDemoTelemetry(DEFAULT_PROFILE.cityId, 48));
  const [statusMessage, setStatusMessage] = useState('Zero-Key Demo Mode active for Delhi.');
  const [apiExplanation, setApiExplanation] = useState<{ explanation: GeminiExplanationResponse; source: string } | null>(null);
  const copy = getUiCopy(lang);
  const plan = useMemo(() => buildDeterministicPlan(profile, snapshot), [profile, snapshot]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.setAttribute('data-theme', theme);
  }, [lang, theme]);

  async function refreshFromBackend(nextProfile: HouseholdProfile, mode: 'live' | 'demo'): Promise<void> {
    if (mode === 'demo') {
      const demo = buildDemoTelemetry(nextProfile.cityId, 48);
      setSnapshot(demo);
      setApiExplanation(null);
      setStatusMessage(`Zero-Key Demo Mode updated for ${demo.cityName}.`);
      return;
    }
    setStatusMessage(`Fetching live Open-Meteo telemetry and grounded plan for ${nextProfile.cityId}...`);
    const result = await fetchLivePlanAndTelemetry(nextProfile);
    setSnapshot(result.snapshot);
    setApiExplanation(result.apiExplanation);
    setStatusMessage(result.status);
  }

  return (
    <div data-theme={theme} className="min-h-screen">
      <a href="#main-content" className="vg-btn-primary sr-only fixed left-4 top-4 z-50 rounded-lg px-4 py-3 text-sm font-semibold focus:not-sr-only">
        {copy.skipToContent}
      </a>
      <AppHeader
        copy={copy} theme={theme} lang={lang}
        onToggleTheme={() => { setTheme((t) => (t === 'light' ? 'dark' : 'light')); }}
        onToggleLang={() => { setLang((l) => (l === 'en' ? 'hi' : 'en')); }}
      />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        <ProfileControls
          copy={copy} profile={profile} dataMode={dataMode} statusMessage={statusMessage}
          onDataModeChange={(mode) => { setDataMode(mode); void refreshFromBackend(profile, mode); }}
          onApplyProfile={(next) => { setProfile(next); void refreshFromBackend(next, dataMode); }}
        />
        <DashboardTabs
          copy={copy} profile={profile} snapshot={snapshot} plan={plan}
          explanation={apiExplanation?.explanation ?? makeLocalBackupExplanation(plan)}
          explanationSource={apiExplanation?.source ?? 'offline_deterministic'}
        />
      </main>
      <footer className="vg-surface mt-8 border-t px-4 py-4 text-center text-xs">
        <p className="vg-muted mx-auto max-w-4xl">{copy.footerNote}</p>
      </footer>
    </div>
  );
}
