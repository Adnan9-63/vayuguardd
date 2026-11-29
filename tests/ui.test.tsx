import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { axe } from 'jest-axe';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.js';
import {
  parseGeminiExplanationClient,
  parseTelemetrySnapshotClient,
  validateHouseholdProfileClient,
} from '../src/lib/clientValidate.js';
import { buildDemoTelemetry } from '../src/lib/engine/cities.js';
import { buildDeterministicPlan } from '../src/lib/engine/planner.js';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function assertAllTabsAxeClean(container: HTMLElement): Promise<void> {
  const tabs = screen.getAllByRole('tab');
  expect(tabs).toHaveLength(4);
  for (const tab of tabs) {
    fireEvent.click(tab);
    expect(tab).toHaveAttribute('aria-selected', 'true');
    const results = await axe(container);
    expect(results.violations).toEqual([]);
  }
}

function makeBengaluruLiveFetch(): typeof fetch {
  const snap = buildDemoTelemetry('bengaluru', 24);
  const fakePlan = buildDeterministicPlan(
    {
      cityId: 'bengaluru',
      occupants: { adults: 1, children: 0, elderly: 1, respiratoryRisk: false, pregnant: true },
      home: {
        roomVolumeM3: 75, ventilationTier: 'weatherstripped', cookingFuel: 'induction_solar',
        hasRangeHood: true, usesMosquitoCoil: true, usesIncense: true, sweepingMethod: 'damp_mop', purifierType: 'hepa_150',
      },
      commute: { mode: 'metro', oneWayKm: 5, tripsPerDay: 2, outdoorExerciseHours: 1, dailyHoursIndoors: 21, dailyHoursInTransit: 2 },
    },
    snap,
  );
  return vi.fn((url: string | URL | Request) => {
    const rawUrl = typeof url === 'string' ? url : url instanceof URL ? url.href : url.url;
    if (rawUrl.includes('/api/telemetry')) {
      return Promise.resolve(new Response(JSON.stringify(snap), { status: 200 }));
    }
    return Promise.resolve(
      new Response(
        JSON.stringify({
          plan: fakePlan,
          explanation: {
            headline: 'Bengaluru live grounded plan',
            situationSummary: 'Live Open-Meteo telemetry confirms satisfactory conditions.',
            actionExplanations: [],
            tradeoffNote: 'Solar induction avoids grid penalty.',
            safetyDisclaimer: 'Consult physician if needed.',
          },
          explanationMeta: { source: 'gemini' },
        }),
        { status: 200 },
      ),
    );
  });
}

describe('VayuGuard Accessibility (WCAG 2.2 AA) & Theme Coverage', () => {
  it('passes axe with 0 violations across all 4 tabs in Light theme', async () => {
    const { container } = render(<App initialMode="demo" />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('VayuGuard');
    expect(screen.getByText('Skip to main content')).toBeInTheDocument();
    await assertAllTabsAxeClean(container);
  }, 15_000);

  it('passes axe with 0 violations across all 4 tabs in Dark theme', async () => {
    const { container } = render(<App initialMode="demo" />);
    fireEvent.click(screen.getByRole('button', { name: /Switch to Dark Theme/i }));
    await assertAllTabsAxeClean(container);
  }, 15_000);

  it('supports WAI-ARIA keyboard tablist navigation and English/Hindi toggle', () => {
    render(<App initialMode="demo" />);
    const tabs = screen.getAllByRole('tab');
    if (tabs[0]) fireEvent.keyDown(tabs[0], { key: 'ArrowRight' });
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
    if (tabs[1]) fireEvent.keyDown(tabs[1], { key: 'End' });
    expect(tabs[3]).toHaveAttribute('aria-selected', 'true');
    if (tabs[3]) fireEvent.keyDown(tabs[3], { key: 'ArrowLeft' });
    expect(tabs[2]).toHaveAttribute('aria-selected', 'true');
    if (tabs[2]) fireEvent.keyDown(tabs[2], { key: 'Home' });
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');

    fireEvent.click(screen.getByRole('button', { name: /हिन्दी में देखें/i }));
    expect(document.documentElement.lang).toBe('hi');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('वायुगार्ड');
  });
});

describe('Interactive Controls & Validation Alert Focus', () => {
  it('focuses role="alert" validation summary on invalid input and updates on valid submit', async () => {
    render(<App initialMode="demo" />);
    const volInput = screen.getByLabelText(/Primary Zone Volume/i);
    fireEvent.change(volInput, { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: /Recalculate Plan/i }));
    const alertEl = await screen.findByRole('alert');
    expect(alertEl).toHaveFocus();

    fireEvent.change(volInput, { target: { value: '80' } });
    fireEvent.change(screen.getByLabelText(/Weekly Commute Distance/i), { target: { value: '2000' } });
    fireEvent.click(screen.getByRole('button', { name: /Recalculate Plan/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/0 and 1500/i);

    fireEvent.change(screen.getByLabelText(/Weekly Commute Distance/i), { target: { value: '40' } });
    fireEvent.change(screen.getByLabelText(/Indian City/i), { target: { value: 'mumbai' } });
    fireEvent.click(screen.getByRole('button', { name: /Recalculate Plan/i }));
    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.getByText(/Zero-Key Demo Mode updated for Mumbai\./i)).toBeInTheDocument();
    });
  });

  it('exercises Indoor Air Lab controls and Live/Demo fallback', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('Offline'))));
    render(<App initialMode="demo" />);
    fireEvent.click(screen.getByRole('tab', { name: /Indoor Air Lab/i }));
    const panel = within(screen.getByRole('tabpanel'));
    fireEvent.change(panel.getByLabelText(/Simulated Filtration/i), { target: { value: 'cr_box_med_681' } });
    fireEvent.change(panel.getByLabelText(/Simulated Envelope Tightness/i), { target: { value: 'weatherstripped' } });
    fireEvent.click(panel.getByLabelText(/Simulated Ducted Range Hood/i));
    fireEvent.click(panel.getByLabelText(/Simulated Bed Net Instead of Coil/i));
    expect(panel.getByText(/Inhaled PM2.5 dose:/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Live Open-Meteo/i }));
    await waitFor(() => {
      expect(screen.getByText(/switched to offline Demo Mode/i)).toBeInTheDocument();
    });
  });
});

describe('Live Open-Meteo Mode & Full Household Form Coverage', () => {
  it('hydrates Live Open-Meteo mode and submits all household profile inputs', async () => {
    vi.stubGlobal('fetch', makeBengaluruLiveFetch());
    render(<App initialMode="demo" />);
    const inputs: [RegExp, string][] = [
      [/Indian City/i, 'bengaluru'], [/Weekly Commute Distance/i, '50'], [/Primary Commute Mode/i, 'metro'],
      [/Cooking Fuel/i, 'induction_solar'], [/Building Envelope/i, 'weatherstripped'],
      [/Active Air Filtration/i, 'hepa_150'], [/Floor Cleaning Method/i, 'damp_mop'],
      [/Adults/i, '1'], [/Children/i, '0'], [/Elderly/i, '1'],
    ];
    for (const [label, value] of inputs) fireEvent.change(screen.getByLabelText(label), { target: { value } });
    for (const checkLabel of [/Asthma \/ Respiratory Risk/i, /Pregnant Member/i, /Ducted Range Hood/i, /Mosquito Coil Indoors/i, /Incense Indoors/i]) {
      fireEvent.click(screen.getByLabelText(checkLabel));
    }
    fireEvent.click(screen.getByRole('button', { name: /Recalculate Plan/i }));
    fireEvent.click(screen.getByRole('button', { name: /Live Open-Meteo/i }));
    await waitFor(() => {
      expect(screen.getByText(/Updated live analysis for Bengaluru\./i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Zero-Key Demo/i }));
    await waitFor(() => {
      expect(screen.getByText(/Zero-Key Demo Mode updated for Bengaluru\./i)).toBeInTheDocument();
    });
  });

  it('validates client boundary error branches cleanly', async () => {
    const snap = buildDemoTelemetry('delhi', 24);
    expect(parseTelemetrySnapshotClient(null)).toBeNull();
    expect(parseTelemetrySnapshotClient({ cityId: 'delhi' })).toBeNull();
    expect(parseTelemetrySnapshotClient(snap)?.cityId).toBe('delhi');
    expect(parseGeminiExplanationClient(null)).toBeNull();
    expect(parseGeminiExplanationClient({ headline: 'x', situationSummary: 'y', tradeoffNote: 'z', safetyDisclaimer: 'd', actionExplanations: [{ actionId: 'FAKE' }] })).toBeNull();
    const bad = validateHouseholdProfileClient({
      cityId: '',
      occupants: { adults: 0, children: 0, elderly: 0, respiratoryRisk: false, pregnant: false },
      home: {
        roomVolumeM3: 5, ventilationTier: 'standard', cookingFuel: 'lpg', hasRangeHood: false,
        usesMosquitoCoil: false, usesIncense: false, sweepingMethod: 'dry_broom', purifierType: 'none',
      },
      commute: { mode: 'car_petrol', oneWayKm: 200, tripsPerDay: 2, outdoorExerciseHours: 1, dailyHoursIndoors: 23, dailyHoursInTransit: 2 },
    });
    expect(bad.ok).toBe(false);
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('{}', { status: 503 }))));
    render(<App initialMode="demo" />);
    fireEvent.click(screen.getByRole('button', { name: /Live Open-Meteo/i }));
    await waitFor(() => {
      expect(screen.getByText(/Updated live analysis for Delhi\./i)).toBeInTheDocument();
    });
  });
});
