const REQUIRED_HEADERS = [
  'content-security-policy',
  'strict-transport-security',
  'x-frame-options',
  'x-content-type-options',
  'referrer-policy',
  'permissions-policy',
  'cross-origin-opener-policy',
];

const SAMPLE_PROFILE = {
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

function assert(cond, msg) {
  if (!cond) {
    process.stderr.write(`SMOKE FAIL: ${msg}\n`);
    process.exit(1);
  }
}

function validateUrl(raw) {
  assert(Boolean(raw), 'Pass deployed HTTPS URL as CLI arg or SMOKE_URL env var.');
  const url = new URL(String(raw));
  assert(url.protocol === 'https:', `Expected HTTPS URL, got ${url.protocol}`);
  assert(url.hostname !== 'localhost' && !url.hostname.startsWith('127.'), 'Refusing localhost smoke target');
  return url;
}

function checkSecurityHeaders(res, label) {
  for (const h of REQUIRED_HEADERS) {
    assert(res.headers.has(h), `${label} missing header ${h}`);
  }
  const csp = res.headers.get('content-security-policy') ?? '';
  assert(!csp.includes('unsafe-inline') && !csp.includes('unsafe-eval'), `${label} CSP contains unsafe directive`);
}

async function runSmoke() {
  const baseUrl = validateUrl(process.argv[2] ?? process.env['SMOKE_URL']);
  const origin = baseUrl.origin;

  const homeRes = await fetch(`${origin}/`);
  assert(homeRes.status === 200, `GET / expected 200, got ${String(homeRes.status)}`);
  checkSecurityHeaders(homeRes, 'GET /');

  const telRes = await fetch(`${origin}/api/telemetry?cityId=delhi&mode=demo`);
  assert(telRes.status === 200, `GET /api/telemetry expected 200, got ${String(telRes.status)}`);
  checkSecurityHeaders(telRes, 'GET /api/telemetry');
  const telJson = await telRes.json();
  assert(Array.isArray(telJson.hourly) && telJson.hourly.length >= 24, 'Telemetry contract missing hourly array');

  const planRes = await fetch(`${origin}/api/plan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify({ profile: SAMPLE_PROFILE, mode: 'demo' }),
  });
  assert(planRes.status === 200, `POST /api/plan expected 200, got ${String(planRes.status)}`);
  const planJson = await planRes.json();
  assert(Boolean(planJson.plan?.planId) && Boolean(planJson.explanation?.headline), 'Plan JSON contract invalid');

  const badRes = await fetch(`${origin}/api/plan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify({ profile: { cityId: '' } }),
  });
  assert(badRes.status === 400, `Invalid POST /api/plan expected 400, got ${String(badRes.status)}`);

  const bigRes = await fetch(`${origin}/api/plan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: 'x'.repeat(9000),
  });
  assert(bigRes.status === 413, `Oversized POST /api/plan expected 413, got ${String(bigRes.status)}`);
  process.stdout.write(`SMOKE PASS: ${origin} verified (200, headers, telemetry, plan, 400, 413).\n`);
}

await runSmoke();
