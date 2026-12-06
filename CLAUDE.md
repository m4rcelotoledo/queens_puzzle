# Queens Puzzle — CLAUDE.md

## Project Overview

React SPA (PWA) that records daily times of a group playing the Queens Puzzle, computes **daily / weekly / monthly podiums** and **per-player stats**. Data lives in **Firestore**; sign-in with **Firebase Auth (Google)**; write access is gated by the custom claim **`isAllowed`**, granted by the Cloud Function in `functions/`. Frontend deployed on **Netlify** (deploy previews: `docs/NETLIFY_DEPLOY_PREVIEWS.md`).

## Tech Stack

- **React 19** — functional components + hooks only
- **JavaScript (ES modules)** — no TypeScript
- **Vite 8** — build tool and dev server; `vite.config.js` also holds the Vitest config
- **npm** — package manager (`package-lock.json` is the source of truth; CI uses `npm ci`)
- **Tailwind CSS 4** — styling, `dark:` variants driven by the `dark` class on `documentElement`
- **Framer Motion** (animations), **Recharts** (charts), **Sonner** (toasts), **canvas-confetti**
- **Firebase** — app, auth, firestore, analytics
- **vite-plugin-pwa** (Workbox) — service worker, `registerType: 'autoUpdate'`
- **Vitest + jsdom + Testing Library** — testing stack
- **Cloud Functions for Firebase v2** (`functions/`, CommonJS, region `southamerica-east1`)

Node.js version: `.nvmrc` (CI) and ASDF (`.tool-versions`, local, git-ignored).

## Development Commands

```bash
npm run dev            # Dev server at http://localhost:5173
npm run build          # Production build (dist/)
npm run preview        # Preview the production build
npm run lint           # ESLint (code quality)
npm run format         # Prettier --write (layout)
npm run format:check   # Prettier --check (CI)
npm test               # Vitest single run
npm run test:watch     # Vitest watch mode
npm run test:coverage  # Vitest with coverage (thresholds enforced)
npm run test:ci        # What CI runs
npm audit              # Must stay at 0 vulnerabilities (also inside functions/)
npm test --prefix functions  # Cloud Functions unit tests (node:test)
```

## Project Structure

```
src/
  components/   # UI components (data + callbacks via props) and their *.test.jsx
  hooks/        # useAuth, useGameData (Firestore), useTheme, useMediaQuery
  utils/        # calculations.js (ranking/date rules), sfx, scheduleIdleTask
  App.jsx       # Root component
  main.jsx      # Entry point (Firebase init, PWA)
  setupVitest.js# Global test setup: Firebase mocks, matchMedia, jsdom polyfills
functions/      # Cloud Function setAllowedUserClaim (admin-only; own package.json / lockfile, node:test)
docs/           # Technical docs (pt-BR)
```

## Post-Implementation Validation

Before calling any feature or fix done, run and make green:

1. `npm run format` then `npm run lint` — fix every violation
2. `npm test` (or `npm run test:coverage` when coverage may move)
3. `npm run build` — whenever dependencies, Vite config or imports change
4. Review test coverage of the diff with the `test-coverage-on-change` skill

## Testing — Top Priority

Tests are written with the change and must stay green. Detailed rules: `.claude/rules/testing-conventions.md`.

- Tests sit next to the code: `src/**/*.test.{js,jsx}`.
- Coverage thresholds (`vite.config.js` → `test.coverage.thresholds`): **≥ 95%** statements, lines, functions.
- Changing ranking rules ⇒ update `src/utils/calculations.test.js` (and the flow in `src/App.test.jsx` if needed).

## Domain Rules (summary — full detail in `docs/PROJECT_RULES.md`)

- **Scoring:** 1 point per daily win; **3 points on Sunday** (`dayOfWeek === 0`). Win = 1st place of the day.
- **Daily ordering** (`sortDailyResults`, single source for every podium and stats): `totalTime > 0` before `0`; then lowest time; same time → weekly tie-break: whoever missed a played day in the window loses, then lowest average `totalTime` in the window; then name (`localeCompare`). Window = days of the same week before the tied day; on Monday, the whole previous week. Zero-time players alphabetical.
- **Daily podium** (`calculateDailyPodium`): `null` when there is no data or every time is 0.
- **Weekly / monthly tie-break:** `wins` ↓ → `gamesPlayed` ↓ → `totalTime` (sum of all days with time > 0) ↑ → name. Keep weekly and monthly in parity.
- **Week** = Monday to Sunday. **Month** = scores whose `date` falls in the selected month (parse anchored at `T12:00:00Z`).
- **Single source of truth:** all ranking and date logic lives in `src/utils/calculations.js` — never duplicate it in components.
- **Timezone:** date keys are ISO `YYYY-MM-DD`; changing date logic requires edge-case tests (leap year, year boundary, CI timezone).

## Firestore

- `appId`: `queens-puzzle`
- Players: `artifacts/queens-puzzle/config/players` → `names: string[]`
- Scores: `artifacts/queens-puzzle/public/data/scores/{YYYY-MM-DD}` → `date`, `dayOfWeek`, `results[]` (`name`, `time`, `bonusTime`, `totalTime`)

## Code Conventions

Detailed rules: `.claude/rules/code-quality.md`.

- **Language:** code, comments, identifiers and commit messages in **English**; UI copy, user messages and `docs/` in **pt-BR**.
- **Formatting:** Prettier (`.prettierrc.json`) — double quotes, semicolons, trailing commas, 80 columns, 2 spaces, LF; `.editorconfig` mirrors the editor basics. `LICENSE` is never reformatted.
- **Scope:** minimal, focused changes — no gratuitous refactors or unrequested files.
- **Docs:** when business rules or conventions change, update `docs/PROJECT_RULES.md` (and README if user-visible).

## Critical Hook Rule

Custom hook return objects are **new every render**. Never put the whole hook return in `useEffect`/`useMemo`/`useCallback` deps:

```js
// WRONG — re-runs every render, may loop ("Maximum update depth exceeded")
const auth = useAuth();
useEffect(() => { ... }, [auth]);

// CORRECT — destructure, list only what you need
const { user, isAllowed } = useAuth();
useEffect(() => { ... }, [user, isAllowed]);
```

## Environment Variables

Copy `.env.sample` to `.env.local`. All `VITE_FIREBASE_*` (API key, auth domain, project id, storage bucket, messaging sender id, app id, measurement id). `VITE_APP_VERSION` is injected at build time from `package.json` (`0.0.0-test` under Vitest).

## CI/CD

- **GitHub Actions:** `.github/workflows/test.yml` (lint + tests + Codecov) on push to `master`/`develop` and PRs; `release-tag.yml` creates tag `v{version}` on push to `master`.
- **Versioning:** bump `version` in `package.json` (and lockfile) before merging to `master`.
- **Dependencies:** `.npmrc` sets `min-release-age` (supply-chain gate: packages must be published for at least 1 day). Dependabot opens bump PRs.

## PWA

- Service worker via Workbox (`vite-plugin-pwa`), `autoUpdate`.
- Firebase / Google APIs use `NetworkOnly` — never cache auth or Firestore traffic.
