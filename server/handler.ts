import { z } from 'zod';
import { buildDemoTelemetry, getCityById } from '../src/lib/engine/cities.js';
import { buildDeterministicPlan } from '../src/lib/engine/planner.js';
import { HouseholdProfileSchema, type TelemetrySnapshot } from '../src/lib/schemas/index.js';
import { explainDeterministicPlan, type GeminiExplainer } from './gemini.js';
import { fetchOpenMeteoTelemetry, type SafeFetcher } from './proxy.js';

class UnknownCityError extends Error {
  constructor() {
    super('Unknown city identifier');
    this.name = 'UnknownCityError';
  }
}

export const SECURITY_HEADERS: Record<string, string> = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests",
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cache-Control': 'no-store',
};

const MAX_BODY_BYTES = 8192;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_RPM = 10;
const MAX_RATE_BUCKETS = 1000;

const TelemetryQuerySchema = z.object({
  cityId: z.string().min(1).max(64).default('delhi'),
  mode: z.enum(['live', 'demo']).default('live'),
});

const PlanRequestBodySchema = z.object({
  profile: HouseholdProfileSchema,
  mode: z.enum(['live', 'demo']).default('live'),
  userContext: z.string().max(240).optional(),
});

export interface RateLimiter {
  check: (ip: string) => { allowed: true } | { allowed: false; retryAfterSec: number };
}

export function createRateLimiter(
  maxRequests = RATE_LIMIT_MAX_RPM,
  windowMs = RATE_LIMIT_WINDOW_MS,
  now: () => number = Date.now,
): RateLimiter {
  const buckets = new Map<string, number[]>();

  return {
    check(ip: string) {
      const currentNow = now();
      const cutoff = currentNow - windowMs;
      const recent = (buckets.get(ip) ?? []).filter((t) => t > cutoff);
      if (recent.length >= maxRequests) {
        const oldest = recent[0] ?? currentNow;
        const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - currentNow) / 1000));
        buckets.set(ip, recent);
        return { allowed: false, retryAfterSec };
      }
      if (!buckets.has(ip) && buckets.size >= MAX_RATE_BUCKETS) {
        const oldestKey = buckets.keys().next().value;
        if (oldestKey !== undefined) buckets.delete(oldestKey);
      }
      recent.push(currentNow);
      buckets.set(ip, recent);
      return { allowed: true };
    },
  };
}

const defaultRateLimiter = createRateLimiter();

export interface HandlerDeps {
  readonly fetcher?: SafeFetcher;
  readonly explainer?: GeminiExplainer;
  readonly rateLimiter?: RateLimiter;
}

function jsonResponse(
  body: unknown,
  status: number,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...SECURITY_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    },
  });
}

function extractClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  const first = forwarded?.split(',')[0]?.trim();
  if (first) return first;
  return request.headers.get('x-real-ip')?.trim() ?? '127.0.0.1';
}

function resolveExpectedOrigin(request: Request): string | null {
  try {
    const reqUrl = new URL(request.url);
    const hostHeader = request.headers.get('host');
    return hostHeader ? `${reqUrl.protocol}//${hostHeader}` : reqUrl.origin;
  } catch {
    return null;
  }
}

function checkHeaderOrigin(headerValue: string | null, expected: string | null): boolean {
  if (headerValue === null) return true;
  if (headerValue === 'null' || !expected) return false;
  try {
    return new URL(headerValue).origin === expected;
  } catch {
    return false;
  }
}

function isSameOriginPost(request: Request): boolean {
  if (request.headers.get('sec-fetch-site') === 'cross-site') return false;
  const expected = resolveExpectedOrigin(request);
  const originHeader = request.headers.get('origin');
  if (originHeader !== null) return checkHeaderOrigin(originHeader, expected);
  return checkHeaderOrigin(request.headers.get('referer'), expected);
}

async function parseBoundedPlanBody(
  request: Request,
): Promise<{ ok: true; data: z.infer<typeof PlanRequestBodySchema> } | { ok: false; response: Response }> {
  const contentLengthHeader = request.headers.get('content-length');
  if (contentLengthHeader !== null && Number(contentLengthHeader) > MAX_BODY_BYTES) {
    return { ok: false, response: jsonResponse({ error: 'Request payload exceeds 8 KB limit', code: 'PAYLOAD_TOO_LARGE' }, 413) };
  }
  const buffer = await request.arrayBuffer();
  if (buffer.byteLength > MAX_BODY_BYTES) {
    return { ok: false, response: jsonResponse({ error: 'Request payload exceeds 8 KB limit', code: 'PAYLOAD_TOO_LARGE' }, 413) };
  }
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(new TextDecoder('utf-8').decode(buffer));
  } catch {
    return { ok: false, response: jsonResponse({ error: 'Malformed JSON body', code: 'BAD_REQUEST' }, 400) };
  }
  const body = PlanRequestBodySchema.safeParse(parsedJson);
  if (!body.success) {
    return { ok: false, response: jsonResponse({ error: 'Invalid household profile payload', code: 'BAD_REQUEST' }, 400) };
  }
  return { ok: true, data: body.data };
}

async function resolveTelemetryForCity(
  cityId: string,
  mode: 'live' | 'demo',
  fetcher: SafeFetcher | undefined,
  allowOfflineBackup: boolean,
): Promise<TelemetrySnapshot> {
  const city = getCityById(cityId);
  if (!city) throw new UnknownCityError();
  if (mode === 'demo') return buildDemoTelemetry(city.id, 48);
  try {
    return await fetchOpenMeteoTelemetry(
      city.id,
      city.name,
      city.isNcr,
      city.latitude,
      city.longitude,
      fetcher,
    );
  } catch (error) {
    if (allowOfflineBackup) return buildDemoTelemetry(city.id, 48);
    throw error;
  }
}

export async function handleTelemetryRequest(
  request: Request,
  deps: HandlerDeps = {},
): Promise<Response> {
  if (request.method !== 'GET') {
    return jsonResponse({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, 405, { Allow: 'GET' });
  }
  const url = new URL(request.url);
  const queryParsed = TelemetryQuerySchema.safeParse({
    cityId: url.searchParams.get('cityId') ?? undefined,
    mode: url.searchParams.get('mode') ?? undefined,
  });
  if (!queryParsed.success) {
    return jsonResponse({ error: 'Invalid telemetry query parameters', code: 'BAD_REQUEST' }, 400);
  }
  try {
    const snapshot = await resolveTelemetryForCity(queryParsed.data.cityId, queryParsed.data.mode, deps.fetcher, false);
    return jsonResponse(snapshot, 200);
  } catch (error) {
    if (error instanceof UnknownCityError) {
      return jsonResponse({ error: 'Unknown city identifier', code: 'BAD_REQUEST' }, 400);
    }
    return jsonResponse({ error: 'Upstream telemetry feed unavailable', code: 'UPSTREAM_UNAVAILABLE' }, 503);
  }
}

export async function handlePlanRequest(
  request: Request,
  deps: HandlerDeps = {},
): Promise<Response> {
  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, 405, { Allow: 'POST' });
  }
  if (!isSameOriginPost(request)) {
    return jsonResponse({ error: 'Cross-origin request rejected', code: 'FORBIDDEN' }, 403);
  }
  const rateCheck = (deps.rateLimiter ?? defaultRateLimiter).check(extractClientIp(request));
  if (!rateCheck.allowed) {
    return jsonResponse({ error: 'Rate limit exceeded. Try again shortly.', code: 'RATE_LIMITED' }, 429, {
      'Retry-After': String(rateCheck.retryAfterSec),
    });
  }
  const body = await parseBoundedPlanBody(request);
  if (!body.ok) return body.response;
  try {
    const telemetry = await resolveTelemetryForCity(body.data.profile.cityId, body.data.mode, deps.fetcher, true);
    const plan = buildDeterministicPlan(body.data.profile, telemetry);
    const explanationResult = deps.explainer
      ? await deps.explainer.explain(body.data.profile, plan, body.data.userContext)
      : await explainDeterministicPlan(body.data.profile, plan, body.data.userContext);
    return jsonResponse(
      {
        telemetrySource: telemetry.source,
        plan,
        explanation: explanationResult.explanation,
        explanationMeta: {
          source: explanationResult.source,
          modelUsed: explanationResult.modelUsed,
          cached: explanationResult.cached,
          scrubbedNumbersCount: explanationResult.scrubbedNumbersCount,
          discardedActionIdsCount: explanationResult.discardedActionIdsCount,
        },
      },
      200,
    );
  } catch {
    return jsonResponse({ error: 'Unable to compute plan for specified city', code: 'BAD_REQUEST' }, 400);
  }
}
