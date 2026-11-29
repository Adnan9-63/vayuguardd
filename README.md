# VayuGuard — Deterministic Urban Air Quality & Carbon Assistant

**Hack2skill PromptWars Virtual Challenge 6** — A deterministic, privacy-preserving, WCAG 2.2 AA urban air quality, indoor exposure, and household carbon assistant built with **React 19, Vite, Tailwind CSS v4, TypeScript 5.9 (strict), Zod, `@google/genai`, and Vercel Node ESM serverless functions**.

> **Zero LLM-Invented Numbers Guarantee:** Every AQI sub-index, GRAP stage, thermal inversion window, steady-state indoor PM2.5 (`Cin`), daily inhaled dose (`µg/day`), Berkeley Earth cigarette-equivalent, net CO2e delta (`kg/day`), and `DoNoHarmGuard` decision is computed by pure, I/O-free TypeScript math in `src/lib/engine/`. Gemini (`@google/genai`) is strictly limited to explaining locked deterministic outputs and approved `actionId`s.

---

## Challenge 6 Requirement Traceability Matrix (R1–R7)

| Requirement | Capability Delivered | Implementation Files |
| :--- | :--- | :--- |
| **R1 — Dual AQI & Indian Regulatory Context** | Indian CPCB NAQI (0–500 cap, CO `µg/m³ -> mg/m³`, `>=16h` & `>=3` pollutants with PM2.5/PM10 rule), May 2024 US EPA PM2.5 fallback, Delhi-NCR GRAP Stage I–IV, WHO 2021 24h ratio (`15 µg/m³`), explicit NH3/Pb unavailable disclosure | [`src/lib/engine/breakpoints.ts`](src/lib/engine/breakpoints.ts), [`src/lib/engine/aqi.ts`](src/lib/engine/aqi.ts), [`src/components/OverviewTab.tsx`](src/components/OverviewTab.tsx) |
| **R2 — Thermal Inversion & Routine Scheduling** | Scans 24–48h hourly `pm2_5` + `boundary_layer_height` to isolate morning/evening trap windows and midday dispersion ventilation window (`CO2 < 1000 ppm`) | [`src/lib/engine/inversion.ts`](src/lib/engine/inversion.ts), [`src/components/RoutineTab.tsx`](src/components/RoutineTab.tsx) |
| **R3 — Single-Zone IAQ Mass-Balance Lab** | Interactive steady-state solver `Cin = (P·a·Cout + S/V) / (a + k + CADR/V)` covering weatherstripping, mosquito coil/incense cuts, damp microfiber mop, ducted range hood (`>=75%` cut), HEPA (`150 m³/h`), and EPA CR-Box (`350`/`681 m³/h`) | [`src/lib/engine/iaq.ts`](src/lib/engine/iaq.ts), [`src/components/IndoorLabTab.tsx`](src/components/IndoorLabTab.tsx) |
| **R4 — Health Dose & 2026 Net Carbon Accounting** | Age/activity inhaled PM2.5 (`µg/day`), Berkeley Earth cigarette-equivalents (`sum(Ci·ti)/(22·24)`) with mortality disclosure, CEA v22.0 grid (`0.675 kg CO2/kWh`), DESNZ 2026/India transport factors, IPCC LPG (`2.983 kg CO2e/kg`), purifier fan load subtracted for true NET CO2e, and LPG-vs-Induction India-grid trade-off | [`src/lib/engine/impact.ts`](src/lib/engine/impact.ts), [`src/components/SustainabilityTab.tsx`](src/components/SustainabilityTab.tsx) |
| **R5 — Do-No-Harm Planner & Grounded AI** | Tailored `actionId` recommendations filtered by `DoNoHarmGuard` (rejects any swap increasing sensitive member PM2.5 dose or household net CO2e), plus `@google/genai` cascade (`gemini-3.5-flash-lite` -> `gemini-3.8-flash` -> offline backup) with XML prompt quarantine and action/number whitelist merge | [`src/lib/engine/actions.ts`](src/lib/engine/actions.ts), [`src/lib/engine/planner.ts`](src/lib/engine/planner.ts), [`server/gemini.ts`](server/gemini.ts) |
| **R6 — Resilient Live + Zero-Key Demo Operation** | Bundled 15-city Indian winter directory (`Delhi`, `Patna`, `Muzaffarpur`, `Mumbai`, `Bengaluru`, `Kolkata`, `Lucknow`, `Kanpur`, `Jaipur`, `Pune`, `Hyderabad`, `Chennai`, `Ahmedabad`, `Chandigarh`, `Gurugram`) + SSRF-hardened Open-Meteo proxy (`300s` LRU/TTL cache + in-flight dedup) | [`src/lib/engine/cities.ts`](src/lib/engine/cities.ts), [`server/proxy.ts`](server/proxy.ts), [`api/telemetry.ts`](api/telemetry.ts), [`api/plan.ts`](api/plan.ts) |
| **R7 — Inclusive WCAG 2.2 AA Bilingual UI** | Semantic HTML5 landmarks, skip link, `:focus-visible`, Light/Dark >=4.5:1 palettes, `>=44x44 px` touch targets, `prefers-reduced-motion`, EN/HI toggle updating `<html lang>`, WAI-ARIA 4-tab keyboard navigation, SVG charts paired with `.sr-only` HTML `<table>` equivalents, `aria-live="polite"`, and focus-managed `role="alert"` | [`src/App.tsx`](src/App.tsx), [`src/index.css`](src/index.css), [`src/lib/i18n.ts`](src/lib/i18n.ts), [`src/components/ProfileControls.tsx`](src/components/ProfileControls.tsx), [`src/components/DashboardTabs.tsx`](src/components/DashboardTabs.tsx) |

---

## Six-Parameter Evaluation Evidence Table

| Evaluation Parameter | Engineering Controls & Evidence | Verification Command / Files |
| :--- | :--- | :--- |
| **1. Code Quality** | Strict TS (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noUnusedLocals`, `noUnusedParameters`, `erasableSyntaxOnly`); ESLint v9 flat config (`strictTypeChecked`, `stylisticTypeChecked`, `complexity <= 10`, `max-depth <= 4`, `max-lines-per-function <= 60`, `no-console`, `no-explicit-any`); engine files `<= 200` LOC; zero dead exports (`knip`) | `npm run typecheck`, `npm run lint`, `npm run deadcode`, [`GEMINI.md`](GEMINI.md), [`eslint.config.mjs`](eslint.config.mjs), [`tsconfig.json`](tsconfig.json), [`knip.json`](knip.json) |
| **2. Security** | Server-only `GEMINI_API_KEY`; SSRF URL allowlist (`air-quality-api.open-meteo.com`, `api.open-meteo.com`, `generativelanguage.googleapis.com`) blocking HTTP/loopback/RFC1918/metadata IPs & redirects; same-origin `POST` check (`403`); `8 KB` body cap (`413`); `10 RPM` sliding-window rate limiter (`429`); `<user_input>` XML escaping; strict CSP (`no 'unsafe-inline'`/`'unsafe-eval'`), HSTS, `X-Frame-Options: DENY`, `nosniff`, `COOP`; `eslint-plugin-node-security` | `npm run lint`, `npm run test`, `npm run preflight`, [`SECURITY.md`](SECURITY.md), [`vercel.json`](vercel.json), [`server/proxy.ts`](server/proxy.ts), [`server/handler.ts`](server/handler.ts), [`tests/security.test.ts`](tests/security.test.ts) |
| **3. Efficiency** | Zero heavy chart libraries (`< 100 KB` gzip initial JS bundle via pure CSS/SVG visuals & lightweight client boundary validation); `300s` Open-Meteo & `600s` Gemini bounded LRU/TTL caches + in-flight dedup; low thinking budget (`thinkingBudget: 512`) | `npm run build`, `npm run preflight`, [`src/lib/clientValidate.ts`](src/lib/clientValidate.ts), [`server/proxy.ts`](server/proxy.ts), [`server/gemini.ts`](server/gemini.ts) |
| **4. Testing** | Comprehensive Vitest + `jsdom` suite: every CPCB & 2024 EPA breakpoint, CO conversion, worked Delhi `280 µg/m³` math, `fast-check` 200-household determinism/Do-No-Harm property tests, API status codes (`200/400/403/405/413/429/503`), SSRF/prompt-injection security tests, RTL + `jest-axe` UI tests | `npm run test`, [`vitest.config.ts`](vitest.config.ts), [`tests/engine/`](tests/engine/), [`tests/api.test.ts`](tests/api.test.ts), [`tests/security.test.ts`](tests/security.test.ts), [`tests/ui.test.tsx`](tests/ui.test.tsx) |
| **5. Accessibility** | WCAG 2.2 AA enforced statically via `eslint-plugin-jsx-a11y` (`strict`) and dynamically via `axe` across all 4 tabs in both Light and Dark themes (`0` violations); WAI-ARIA `tablist` keyboard arrows/Home/End; `.sr-only` data tables for all charts; non-color-only severity badges; bilingual `<html lang="en|hi">` | `npm run lint`, `npm run test`, [`tests/ui.test.tsx`](tests/ui.test.tsx), [`src/components/`](src/components/) |
| **6. Problem Statement Alignment** | Purpose-built for Indian urban winter inversion air quality (15 cities, CPCB NAQI + GRAP, CR-Box vs HEPA, coil/incense/range hood/mop interventions, honest India-grid LPG-vs-Induction trade-off) with zero-key Demo mode | [`src/lib/engine/`](src/lib/engine/), [`src/App.tsx`](src/App.tsx), [`scripts/smoke.mjs`](scripts/smoke.mjs) |

---

## Measured Quality Proof Table

| Metric | Measured Result | Gate Target |
| :--- | :--- | :--- |
| **Test Suites & Cases** | **7 files, 33 tests passed** (includes `200` `fast-check` randomized household runs) | 100% pass, 0 skipped |
| **Engine Coverage (`src/lib/engine/**`)** | **98.73% Stmts \| 89.61% Branch \| 100% Funcs \| 99.42% Lines** | `>= 95%` lines/funcs/stmts |
| **Schemas Coverage (`src/lib/schemas/**`)** | **100% Stmts \| 100% Branch \| 100% Funcs \| 100% Lines** | `>= 85%` |
| **API Route Coverage (`api/**`)** | **100% Stmts \| 100% Branch \| 100% Funcs \| 100% Lines** | `>= 85%` |
| **Overall Codebase Coverage** | **95.47% Stmts \| 86.40% Branch \| 98.88% Funcs \| 96.96% Lines** | `>= 85%` all metrics |
| **Initial Client JS Bundle** | **279.51 kB raw / 86.58 kB (83.72 KiB) gzip** (+ `3.69 kB` gzip CSS) | `< 100 KB` gzip |
| **Axe Accessibility Audit** | **0 violations** across all 4 tabs in Light & Dark modes (`8` full DOM scans) | `0` violations |
| **ESLint / TypeScript / Knip** | **0 errors, 0 warnings, 0 unused exports/dependencies** | `0` errors/warnings |
| **Tracked Git Repo Size (`main`)** | **49 files, 487 KB (< 5 MB)** (`dist`, `node_modules`, `coverage`, `.env*` excluded) | `< 5 MB`, single `main` branch |

---

## Cited Scientific Sources & GenAI Disclosure

1. **Indian CPCB National Air Quality Index (NAQI)** — Central Pollution Control Board & IIT Kanpur technical specification (`0–500` scale, `>=16h` and `>=3` pollutants with PM2.5/PM10 completeness rule, 8h rolling O3/CO, 24h PM2.5/PM10/NO2/SO2).
2. **Delhi-NCR Graded Response Action Plan (GRAP)** — CAQM Stages I (`201–300`), II (`301–400`), III (`401–450`), and IV (`>450`).
3. **US EPA Revised PM2.5 AQI (Effective May 6, 2024)** — Updated 24h PM2.5 breakpoints (`0.0–9.0`, `9.1–35.4`, `35.5–55.4`, `55.5–125.4`, `125.5–225.4`, `225.5–325.4`, `325.5+ µg/m³`).
4. **WHO Global Air Quality Guidelines (2021)** — 24-hour PM2.5 guideline (`15 µg/m³`).
5. **US EPA Corsi-Rosenthal Box Study** — Holder et al. (2022), *Measuring DIY Air Cleaner Performance* (`350 m³/h` low / `681 m³/h` medium CADR).
6. **Berkeley Earth Air Pollution & Cigarette Equivalence** — `22 µg/m³` 24h PM2.5 = `1` cigarette/day mortality-risk heuristic (with explicit non-linear saturation and non-chemical-equivalence disclosure).
7. **2026 Greenhouse Gas Accounting Factors** — India CEA v22.0 grid emission factor (`0.675 kg CO2/kWh`), rooftop solar PV lifecycle (`0.045 kg CO2/kWh`), UK DESNZ 2026 / India urban fleet transport factors (`0.17`–`0.00 kg CO2e/pkm`), and IPCC LPG combustion factor (`2.983 kg CO2e/kg`).
8. **Atmospheric Model Feed Caveat** — Live Open-Meteo Air Quality (CAMS regional/global reanalysis & forecast) and Boundary Layer Height values are modelled atmospheric estimates; `NH3` and `Pb` are unavailable from this feed and explicitly marked `"Not available from modelled feed"`.
9. **GenAI Usage Disclosure** — `@google/genai` (`gemini-3.5-flash-lite` with `gemini-3.8-flash` fallback and offline deterministic backup) is used solely to narrate locked deterministic engine calculations; any hallucinated `actionId` or model-invented number is stripped server-side prior to client delivery.

---

## Commands

```bash
npm install
npm run dev         # Local Vite client dev server
npm run verify      # typecheck -> lint -> deadcode -> test --coverage -> build
npm run preflight   # Verifies docs, single main branch, <5MB git footprint, <100KB gzip JS, 0 secrets in dist/
node scripts/smoke.mjs https://your-deployed-app.vercel.app
```
