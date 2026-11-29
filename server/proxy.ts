import { z } from 'zod';
import { TelemetrySnapshotSchema, type TelemetrySnapshot } from '../src/lib/schemas/index.js';

const ALLOWED_OUTBOUND_HOSTS = new Set([
  'air-quality-api.open-meteo.com',
  'api.open-meteo.com',
  'generativelanguage.googleapis.com',
]);

const DEFAULT_TIMEOUT_MS = 10_000;
const TELEMETRY_TTL_MS = 300_000;
const MAX_CACHE_ENTRIES = 100;
const BLOCKED_FIRST_OCTETS = new Set([0, 10, 127]);

export class SsrfBlockedError extends Error {
  readonly code = 'SSRF_BLOCKED';
  readonly statusCode = 403;
  constructor(message: string) {
    super(message);
    this.name = 'SsrfBlockedError';
  }
}

export class UpstreamFetchError extends Error {
  readonly code = 'UPSTREAM_UNAVAILABLE';
  readonly statusCode: number;
  constructor(message: string, statusCode = 503) {
    super(message);
    this.name = 'UpstreamFetchError';
    this.statusCode = statusCode;
  }
}

function isBlockedIpv4(octets: readonly number[]): boolean {
  const [a, b] = octets;
  if (a === undefined || b === undefined || BLOCKED_FIRST_OCTETS.has(a)) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return a === 192 && b === 168;
}

function parseDottedIpv4(host: string): number[] | null {
  const parts = host.split('.');
  if (parts.length !== 4 || parts.some((p) => !/^\d{1,3}$/.test(p))) return null;
  const nums = parts.map((p) => Number(p));
  return nums.some((n) => n < 0 || n > 255) ? null : nums;
}

function isBlockedIpv6OrAlias(lower: string): boolean {
  if (lower === 'localhost' || lower.endsWith('.localhost') || lower.endsWith('.local')) return true;
  if (lower === '::1' || lower === '::' || lower === '0:0:0:0:0:0:0:1') return true;
  return lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80') || lower.startsWith('::ffff:');
}

function isBlockedHost(host: string): boolean {
  const bare = host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host;
  const lower = bare.toLowerCase();
  if (isBlockedIpv6OrAlias(lower)) return true;
  if (/^(0x[0-9a-f]+|\d+)$/i.test(lower)) return true;
  const ipv4 = parseDottedIpv4(lower);
  return ipv4 !== null && isBlockedIpv4(ipv4);
}

function hasControlOrWhitespace(value: string): boolean {
  return Array.from(value).some((ch) => ch.charCodeAt(0) <= 32 || ch.charCodeAt(0) === 127);
}

function assertSafeProtocolAndPort(parsed: URL): void {
  if (parsed.protocol !== 'https:') {
    throw new SsrfBlockedError('Only HTTPS outbound requests are permitted');
  }
  if (parsed.username !== '' || parsed.password !== '') {
    throw new SsrfBlockedError('URL credentials are forbidden');
  }
  if (parsed.port !== '' && parsed.port !== '443') {
    throw new SsrfBlockedError('Non-443 outbound ports are forbidden');
  }
}

export function validateUrl(rawUrl: string): URL {
  if (!rawUrl || hasControlOrWhitespace(rawUrl)) {
    throw new SsrfBlockedError('Invalid outbound URL format');
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new SsrfBlockedError('Malformed outbound URL');
  }
  assertSafeProtocolAndPort(parsed);
  if (isBlockedHost(parsed.hostname)) {
    throw new SsrfBlockedError('Loopback, link-local, or private network hosts are blocked');
  }
  if (!ALLOWED_OUTBOUND_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new SsrfBlockedError(`Host ${parsed.hostname} is not on the strict allowlist`);
  }
  return parsed;
}

export interface SafeFetcherOptions {
  readonly fetchImpl?: typeof fetch;
  readonly timeoutMs?: number;
  readonly ttlMs?: number;
  readonly maxEntries?: number;
  readonly now?: () => number;
}

interface CacheEntry {
  readonly expiresAt: number;
  readonly value: unknown;
}

export interface SafeFetcher {
  fetchJson: (rawUrl: string) => Promise<unknown>;
  clearCache: () => void;
}

async function executeSafeFetch(
  fetchImpl: typeof fetch,
  validated: URL,
  timeoutMs: number,
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, timeoutMs);
  try {
    const response = await fetchImpl(validated.toString(), {
      method: 'GET',
      redirect: 'error',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      throw new UpstreamFetchError(`Upstream responded with status ${String(response.status)}`, 503);
    }
    return (await response.json()) as unknown;
  } catch (error) {
    if (error instanceof UpstreamFetchError || error instanceof SsrfBlockedError) throw error;
    throw new UpstreamFetchError('Upstream telemetry request failed or timed out', 503);
  } finally {
    clearTimeout(timer);
  }
}

export function createSafeFetcher(options: SafeFetcherOptions = {}): SafeFetcher {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const ttlMs = options.ttlMs ?? TELEMETRY_TTL_MS;
  const maxEntries = options.maxEntries ?? MAX_CACHE_ENTRIES;
  const now = options.now ?? Date.now;
  const cache = new Map<string, CacheEntry>();
  const inFlight = new Map<string, Promise<unknown>>();

  function getCached(key: string): unknown {
    const entry = cache.get(key);
    if (!entry) return undefined;
    if (now() >= entry.expiresAt) {
      cache.delete(key);
      return undefined;
    }
    cache.delete(key);
    cache.set(key, entry);
    return entry.value;
  }

  function setCached(key: string, value: unknown): void {
    if (cache.size >= maxEntries) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(key, { expiresAt: now() + ttlMs, value });
  }

  async function fetchJson(rawUrl: string): Promise<unknown> {
    const validated = validateUrl(rawUrl);
    const key = validated.toString();
    const cached = getCached(key);
    if (cached !== undefined) return cached;
    const active = inFlight.get(key);
    if (active) return active;
    const task = executeSafeFetch(fetchImpl, validated, timeoutMs)
      .then((data) => {
        setCached(key, data);
        return data;
      })
      .finally(() => {
        inFlight.delete(key);
      });
    inFlight.set(key, task);
    return task;
  }

  return { fetchJson, clearCache: () => { cache.clear(); } };
}

const defaultFetcher = createSafeFetcher();

const OpenMeteoAirSchema = z.object({
  hourly: z.object({
    time: z.array(z.string()).min(1),
    pm2_5: z.array(z.number().nullable()),
    pm10: z.array(z.number().nullable()),
    nitrogen_dioxide: z.array(z.number().nullable()),
    sulphur_dioxide: z.array(z.number().nullable()),
    ozone: z.array(z.number().nullable()),
    carbon_monoxide: z.array(z.number().nullable()),
  }),
});

const OpenMeteoWeatherSchema = z.object({
  hourly: z.object({
    time: z.array(z.string()).min(1),
    boundary_layer_height: z.array(z.number().nullable()),
    temperature_2m: z.array(z.number().nullable()),
    relative_humidity_2m: z.array(z.number().nullable()),
  }),
});

function nonNegOrFallback(val: number | null | undefined, fallback: number): number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0 ? val : fallback;
}

export async function fetchOpenMeteoTelemetry(
  cityId: string,
  cityName: string,
  isNcr: boolean,
  latitude: number,
  longitude: number,
  fetcher: SafeFetcher = defaultFetcher,
): Promise<TelemetrySnapshot> {
  const lat = latitude.toFixed(4);
  const lon = longitude.toFixed(4);
  const airUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&hourly=pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,ozone,carbon_monoxide&forecast_hours=48&timezone=auto`;
  const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=boundary_layer_height,temperature_2m,relative_humidity_2m&forecast_hours=48&timezone=auto`;
  const [airRaw, weatherRaw] = await Promise.all([fetcher.fetchJson(airUrl), fetcher.fetchJson(weatherUrl)]);
  const airParsed = OpenMeteoAirSchema.safeParse(airRaw);
  const weatherParsed = OpenMeteoWeatherSchema.safeParse(weatherRaw);
  if (!airParsed.success || !weatherParsed.success) {
    throw new UpstreamFetchError('Invalid upstream Open-Meteo payload structure', 503);
  }
  const a = airParsed.data.hourly;
  const w = weatherParsed.data.hourly;
  const count = Math.min(48, a.time.length, w.time.length);
  const hourly = Array.from({ length: count }, (_, i) => ({
    timeIso: a.time[i] ?? '2026-01-15T00:00',
    pm2_5: nonNegOrFallback(a.pm2_5[i], 0),
    pm10: nonNegOrFallback(a.pm10[i], 0),
    no2: nonNegOrFallback(a.nitrogen_dioxide[i], 0),
    so2: nonNegOrFallback(a.sulphur_dioxide[i], 0),
    o3: nonNegOrFallback(a.ozone[i], 0),
    coUgM3: nonNegOrFallback(a.carbon_monoxide[i], 0),
    boundaryLayerHeightM: Math.max(10, nonNegOrFallback(w.boundary_layer_height[i], 350)),
    temperatureC: typeof w.temperature_2m[i] === 'number' && Number.isFinite(w.temperature_2m[i]) ? w.temperature_2m[i] : 20,
    relativeHumidityPct: Math.min(100, nonNegOrFallback(w.relative_humidity_2m[i], 60)),
  }));
  const snapshot = TelemetrySnapshotSchema.safeParse({
    source: 'open_meteo',
    cityId,
    cityName,
    isNcr,
    fetchedAtIso: a.time[0] ?? '2026-01-15T00:00',
    hourly,
  });
  if (!snapshot.success) {
    throw new UpstreamFetchError('Normalized upstream telemetry failed schema bounds', 503);
  }
  return snapshot.data;
}
