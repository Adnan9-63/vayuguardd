import { describe, expect, it, vi } from 'vitest';
import { GET as vercelGetTelemetry } from '../api/telemetry.js';
import { POST as vercelPostPlan } from '../api/plan.js';
import { createGeminiExplainer, type GenAiClientLike } from '../server/gemini.js';
import { createRateLimiter, handlePlanRequest, handleTelemetryRequest, SECURITY_HEADERS } from '../server/handler.js';
import { createSafeFetcher, UpstreamFetchError, type SafeFetcher } from '../server/proxy.js';
import type { HouseholdProfile } from '../src/lib/schemas/index.js';

const DELHI_PROFILE: HouseholdProfile = {
  cityId: 'delhi',
  occupants: { adults: 2, children: 1, elderly: 0, respiratoryRisk: true, pregnant: false },
  home: {
    roomVolumeM3: 60,
    ventilationTier: 'standard',
    cookingFuel: 'lpg',
    hasRangeHood: false,
    usesMosquitoCoil: false,
    usesIncense: false,
    sweepingMethod: 'dry_broom',
    purifierType: 'none',
  },
  commute: {
    mode: 'car_petrol',
    oneWayKm: 10,
    tripsPerDay: 2,
    outdoorExerciseHours: 1,
    dailyHoursIndoors: 21,
    dailyHoursInTransit: 2,
  },
};

function makeFakeAirWeatherFetcher(): SafeFetcher {
  const times = Array.from({ length: 24 }, (_, i) => `2026-01-15T${String(i).padStart(2, '0')}:00`);
  const nums = (v: number): number[] => Array.from({ length: 24 }, () => v);
  return {
    clearCache: () => undefined,
    fetchJson: vi.fn((url: string) => {
      if (url.includes('air-quality-api.open-meteo.com')) {
        return Promise.resolve({
          hourly: {
            time: times, pm2_5: nums(200), pm10: nums(320), nitrogen_dioxide: nums(70),
            sulphur_dioxide: nums(20), ozone: nums(55), carbon_monoxide: nums(2000),
          },
        });
      }
      return Promise.resolve({
        hourly: {
          time: times, boundary_layer_height: nums(180), temperature_2m: nums(12), relative_humidity_2m: nums(75),
        },
      });
    }),
  };
}

function makeFakeGeminiClient(mode: 'primary_ok' | 'fallback_to_38' | 'all_503'): GenAiClientLike {
  return {
    models: {
      generateContent: vi.fn(({ model }: { model: string }) => {
        if (mode === 'all_503' || (mode === 'fallback_to_38' && model === 'gemini-3.5-flash-lite')) {
          return Promise.reject(new Error('503 Service Unavailable'));
        }
        return Promise.resolve({
          text: JSON.stringify({
            headline: 'Delhi air quality plan with verified actions',
            situationSummary: 'Outdoor PM2.5 and indoor exposure are reduced cleanly by approved steps.',
            actionExplanations: [
              { actionId: 'DAMP_MICROFIBER_MOP', rationale: 'Cuts indoor dust resuspension.', implementationTip: 'Mop daily.' },
            ],
            tradeoffNote: 'Grid induction raises CO2e unless paired with rooftop solar PV.',
            safetyDisclaimer: 'Consult a clinician for respiratory symptoms.',
          }),
        });
      }),
    },
  };
}

function makePlanRequest(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request('https://vayuguard.example/api/plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://vayuguard.example', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

function assertAllSecurityHeaders(res: Response): void {
  for (const [key, expected] of Object.entries(SECURITY_HEADERS)) {
    expect(res.headers.get(key)).toBe(expected);
  }
  const csp = res.headers.get('Content-Security-Policy') ?? '';
  expect(csp).not.toContain('unsafe-inline');
  expect(csp).not.toContain('unsafe-eval');
}

describe('GET /api/telemetry & Vercel entry', () => {
  it('returns 200 demo, 200 live, 400 invalid, 405 method, and 503 upstream failure', async () => {
    const demoRes = await vercelGetTelemetry(new Request('https://vayuguard.example/api/telemetry?cityId=delhi&mode=demo'));
    expect(demoRes.status).toBe(200);
    assertAllSecurityHeaders(demoRes);

    const liveRes = await handleTelemetryRequest(
      new Request('https://vayuguard.example/api/telemetry?cityId=delhi&mode=live'),
      { fetcher: makeFakeAirWeatherFetcher() },
    );
    expect(liveRes.status).toBe(200);
    const liveJson = (await liveRes.json()) as { source: string; hourly: unknown[] };
    expect(liveJson.source).toBe('open_meteo');
    expect(liveJson.hourly).toHaveLength(24);

    const badCity = await handleTelemetryRequest(new Request('https://vayuguard.example/api/telemetry?cityId=unknown'));
    expect(badCity.status).toBe(400);
    const badMethod = await handleTelemetryRequest(new Request('https://vayuguard.example/api/telemetry', { method: 'POST' }));
    expect(badMethod.status).toBe(405);

    const failingFetcher: SafeFetcher = {
      clearCache: () => undefined,
      fetchJson: () => Promise.reject(new UpstreamFetchError('Down', 503)),
    };
    const downRes = await handleTelemetryRequest(
      new Request('https://vayuguard.example/api/telemetry?cityId=delhi&mode=live'),
      { fetcher: failingFetcher },
    );
    expect(downRes.status).toBe(503);
    assertAllSecurityHeaders(downRes);
  });
});

describe('POST /api/plan — 200, Model Cascade, & 503 Offline Fallback', () => {
  it('serves 200 via primary model, cascades to gemini-3.8-flash, and caches responses', async () => {
    const explainer = createGeminiExplainer({ client: makeFakeGeminiClient('primary_ok') });
    const req1 = makePlanRequest({ profile: DELHI_PROFILE, mode: 'demo' });
    const res1 = await handlePlanRequest(req1, { explainer, rateLimiter: createRateLimiter(10, 60_000) });
    expect(res1.status).toBe(200);
    assertAllSecurityHeaders(res1);
    const body1 = (await res1.json()) as { explanationMeta: { source: string; modelUsed: string; cached: boolean } };
    expect(body1.explanationMeta).toMatchObject({ source: 'gemini', modelUsed: 'gemini-3.5-flash-lite', cached: false });

    const res2 = await handlePlanRequest(makePlanRequest({ profile: DELHI_PROFILE, mode: 'demo' }), {
      explainer, rateLimiter: createRateLimiter(10, 60_000),
    });
    const body2 = (await res2.json()) as { explanationMeta: { cached: boolean } };
    expect(body2.explanationMeta.cached).toBe(true);

    const cascadeExplainer = createGeminiExplainer({ client: makeFakeGeminiClient('fallback_to_38') });
    const res3 = await handlePlanRequest(makePlanRequest({ profile: DELHI_PROFILE, mode: 'demo' }), {
      explainer: cascadeExplainer, rateLimiter: createRateLimiter(10, 60_000),
    });
    const body3 = (await res3.json()) as { explanationMeta: { modelUsed: string } };
    expect(body3.explanationMeta.modelUsed).toBe('gemini-3.8-flash');
  });

  it('returns 200 with offline deterministic backup when Gemini returns 503', async () => {
    const explainer = createGeminiExplainer({ client: makeFakeGeminiClient('all_503') });
    const res = await handlePlanRequest(makePlanRequest({ profile: DELHI_PROFILE, mode: 'demo' }), {
      explainer, rateLimiter: createRateLimiter(10, 60_000),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { explanationMeta: { source: string; modelUsed: string } };
    expect(body.explanationMeta.source).toBe('deterministic_fallback');
    expect(body.explanationMeta.modelUsed).toBe('offline-deterministic-backup');
  });
});

describe('POST /api/plan — 400, 403, 413, 429 & Proxy Caching', () => {
  it('enforces 400 Zod validation, 403 cross-origin, 405 method, and 413 8KB cap', async () => {
    const rl = createRateLimiter(10, 60_000);
    expect((await handlePlanRequest(new Request('https://vayuguard.example/api/plan', { method: 'GET' }))).status).toBe(405);
    const cross = await vercelPostPlan(makePlanRequest({ profile: DELHI_PROFILE }, { Origin: 'https://evil.example' }));
    expect(cross.status).toBe(403);
    assertAllSecurityHeaders(cross);
    const crossSecFetch = await handlePlanRequest(
      makePlanRequest({ profile: DELHI_PROFILE }, { 'Sec-Fetch-Site': 'cross-site' }),
      { rateLimiter: rl },
    );
    expect(crossSecFetch.status).toBe(403);
    const badReferer = await handlePlanRequest(
      new Request('https://vayuguard.example/api/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Referer: 'https://evil.example/page', 'x-real-ip': '198.51.100.7' },
        body: JSON.stringify({ profile: DELHI_PROFILE }),
      }),
      { rateLimiter: rl },
    );
    expect(badReferer.status).toBe(403);

    const badJson = await handlePlanRequest(makePlanRequest('{invalid'), { rateLimiter: rl });
    expect(badJson.status).toBe(400);
    const badSchema = await handlePlanRequest(makePlanRequest({ profile: { cityId: '' } }), { rateLimiter: rl });
    expect(badSchema.status).toBe(400);

    const oversized = 'x'.repeat(9000);
    const bigRes = await handlePlanRequest(makePlanRequest(oversized), { rateLimiter: rl });
    expect(bigRes.status).toBe(413);
  });
});

describe('POST /api/plan — 429 Rate Limit & Proxy Deduplication', () => {
  it('enforces 429 Retry-After at 10 RPM and deduplicates/caches proxy requests', async () => {
    let clock = 10_000;
    const rl = createRateLimiter(10, 60_000, () => clock);
    const explainer = createGeminiExplainer({ apiKey: '' });
    for (let i = 0; i < 10; i += 1) {
      const ok = await handlePlanRequest(
        makePlanRequest({ profile: DELHI_PROFILE, mode: 'demo' }, { 'x-forwarded-for': '203.0.113.5' }),
        { explainer, rateLimiter: rl },
      );
      expect(ok.status).toBe(200);
    }
    const blocked = await handlePlanRequest(
      makePlanRequest({ profile: DELHI_PROFILE, mode: 'demo' }, { 'x-forwarded-for': '203.0.113.5' }),
      { explainer, rateLimiter: rl },
    );
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    assertAllSecurityHeaders(blocked);

    clock += 61_000;
    const afterWindow = await handlePlanRequest(
      makePlanRequest({ profile: DELHI_PROFILE, mode: 'demo' }, { 'x-forwarded-for': '203.0.113.5' }),
      { explainer, rateLimiter: rl },
    );
    expect(afterWindow.status).toBe(200);

    const mockFetch = vi.fn(() => Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 })));
    const fetcher = createSafeFetcher({ fetchImpl: mockFetch, ttlMs: 300_000, maxEntries: 2 });
    const [a, b] = await Promise.all([
      fetcher.fetchJson('https://api.open-meteo.com/v1/forecast?a=1'),
      fetcher.fetchJson('https://api.open-meteo.com/v1/forecast?a=1'),
    ]);
    expect(a).toEqual({ ok: true });
    expect(b).toEqual({ ok: true });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
});
