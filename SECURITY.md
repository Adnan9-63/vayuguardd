# Security Policy — VayuGuard

## Reporting a Vulnerability

If you discover a security vulnerability in VayuGuard, please do not open a public issue with exploit details. Report it privately to the repository maintainers with reproduction steps and impact assessment so it can be verified and patched promptly.

## Security Architecture & Hard Guarantees

### 1. Secrets & API Key Isolation
- `GEMINI_API_KEY` is strictly server-side (`api/` and `server/` only) and is never exposed through `VITE_*` environment variables or client-side JavaScript bundles.
- `.env*` files are excluded from version control via `.gitignore`; only placeholder values appear in `.env.example`.

### 2. Deterministic Engine & AI Grounding Boundary
- All air quality index (AQI) calculations, pollutant sub-indices, exposure doses, vulnerability risk tiers, and `actionId` rankings are computed deterministically by pure, I/O-free math modules in `src/lib/engine/`.
- The Gemini model (`@google/genai`) cannot invent, override, or extrapolate health metrics or numerical values; it only generates explanations bound to deterministic engine outputs and locked `actionId`s.

### 3. Input Validation & XSS Prevention
- All external telemetry, client payloads, and LLM outputs are validated with strict Zod `safeParse` schemas at system boundaries.
- React DOM auto-escaping is enforced everywhere; `dangerouslySetInnerHTML`, `eval`, `new Function`, and dynamic script/HTML injection are strictly prohibited.

### 4. HTTP Security Headers (`vercel.json`)
Production responses enforce strict defense-in-depth HTTP headers:
- `Content-Security-Policy` without `'unsafe-inline'` or `'unsafe-eval'` (`script-src 'self'`, `style-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`)
- `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
- `X-Frame-Options: DENY`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=(self), payment=(), usb=()`
- `Cross-Origin-Opener-Policy: same-origin`

### 5. Automated Security Verification
- Static Node.js security analysis via `eslint-plugin-node-security` (`recommended`) on `server/`, `api/`, and `scripts/`.
- Strict TypeScript compilation (`tsc --noEmit`), zero-warning linting (`eslint . --max-warnings=0`), dead-code elimination (`knip`), and automated preflight verification (`npm run preflight`).
