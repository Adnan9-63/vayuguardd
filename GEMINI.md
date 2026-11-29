# VayuGuard — Engineering & Security Invariants

Project: **VayuGuard (Urban Air Quality Assistant)** — Hack2skill PromptWars Virtual Challenge 6.
Stack: Vite + React 19 + TypeScript 5.7+ (strict) + Tailwind CSS v4 + Zod + `@google/genai` + Vercel Serverless Functions (`api/*.ts`).

These invariants are mandatory and verified by automated checks (`npm run verify` and `npm run preflight`).

## 1. Deterministic Calculation Engine (`src/lib/engine/`)

- **Pure, I/O-free math only**: Files under `src/lib/engine/` MUST NOT perform network requests (`fetch`), filesystem I/O, environment reads (`process.env`), clocks (`Date.now`), randomness (`Math.random`), DOM access, or React imports.
- **File size limit**: Every file in `src/lib/engine/` MUST be `<= 200` lines of code.
- **Function complexity limits**: Every function MUST be `<= 60` lines (excluding blank lines and comments), cyclomatic complexity `<= 10`, and nesting depth `<= 4`.
- **Zero LLM-invented numbers**: The deterministic engine computes every AQI sub-index, overall AQI, pollutant breakpoint, exposure dose, vulnerability modifier, risk tier, and ranked mitigation `actionId`. Gemini ONLY generates grounded natural-language explanations referencing locked `actionId`s and deterministic outputs computed by the engine.

## 2. Strict Type Safety, Security & Code Hygiene

- **Banned constructs**: Zero `any`, `@ts-ignore`, `eslint-disable`, `dangerouslySetInnerHTML`, `eval`, `new Function`, `console.log` (all `console.*` forbidden by `no-console: 'error'`), or unused exports/dependencies.
- **Boundary validation**: All untrusted inputs (API request payloads, query parameters, upstream telemetry, and Gemini model responses) MUST be validated at system boundaries using Zod `safeParse` schemas.
- **Strict TypeScript**: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noUnusedLocals`, `noUnusedParameters`, `noImplicitOverride`, and `verbatimModuleSyntax` are permanently enabled.

## 3. Secrets & Environment Isolation

- **Server-only `GEMINI_API_KEY`**: `GEMINI_API_KEY` may ONLY be read on the server (`server/` or `api/`). NEVER expose it or any API secret via `VITE_*` variables or client-side bundles.
- Never commit `.env*` files containing real credentials (`.env.example` contains placeholders only).

## 4. Vercel Node ESM Compatibility

- `"type": "module"` is enabled project-wide.
- **Explicit `.js` extensions**: Every relative import inside `server/` and `api/` MUST include an explicit `.js` extension (e.g., `import { explainActionPlan } from '../server/gemini.js';`) so compiled/native Node ESM execution on Vercel succeeds without resolution failures.

## 5. Testing & Accessibility

- **Test environment**: All Vitest unit, component, and accessibility tests MUST run under `jsdom` (NEVER `happy-dom`).
- **Coverage floors**: `>= 95%` lines, functions, and statements on `src/lib/engine/**`; `>= 85%` lines, functions, branches, and statements overall.
- **Accessibility**: WCAG 2.1 AA minimum, enforced statically via `eslint-plugin-jsx-a11y` (`strict`) and dynamically via DOM accessibility assertions (`jest-axe` / `axe-core`) in tests.

## 6. Verification Gate

Before marking any feature or fix complete, run:
- `npm run verify` (`typecheck` -> `lint` -> `deadcode` -> `test` -> `build`)
- `npm run preflight`
