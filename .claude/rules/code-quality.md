---
paths:
  - "src/**/*.{js,jsx}"
  - "functions/**/*.js"
  - "*.config.js"
---

# Code Quality — Queens Puzzle

## 1. General

- **Language:** code, comments, identifiers, CSS class names, DOM ids and data attributes in English. UI copy, toasts and `docs/` in pt-BR (technical terms may stay in English).
- **Style:** layout is owned by **Prettier** (`.prettierrc.json`, pinned version in `package.json`): double quotes, semicolons, trailing commas, 80 columns, 2 spaces, LF. Run `npm run format` after editing; never hand-format against it. ESLint (`eslint-config-prettier` last) only checks code quality. Both `npm run lint` and `npm run format:check` must be clean.
- **Minimal diffs:** change what the task needs; no drive-by refactors, renames or new files that weren't asked for.
- **Done = green:** lint, tests and `npm run build` pass before a change is considered complete.
- **JSDoc** (English) on exported pure functions, especially in `src/utils/`.

## 2. React

- Functional components + hooks only. Small components with a single responsibility; data and callbacks come via props (`TimeInputForm` is the reference).
- Extract stateful or side-effect logic to a custom hook in `src/hooks/` (e.g. Firestore access stays in `useGameData`, auth in `useAuth`).
- Domain logic (ranking, scoring, dates) lives in `src/utils/calculations.js` as pure functions — components only call it.
- State: local state + props; no global store unless complexity really demands it.

## 3. Hook dependencies (MANDATORY)

- A custom hook's return object is **new every render**. Never use the whole object as a dependency of `useEffect` / `useMemo` / `useCallback` — destructure and list only primitives or stable functions.
- Functions a hook exposes to consumers must be stable (`useCallback` with correct deps) so consumers can depend on them safely.
- When adding a `useEffect` that subscribes to Firestore (`onSnapshot`) or starts async work, return the cleanup (unsubscribe / cancel flag) and review the deps array.
- `react-hooks/rules-of-hooks` is an error; `react-hooks/exhaustive-deps` warnings must be fixed or explicitly justified in a comment.

## 4. Firebase and error handling

- Wrap async Firebase calls (`setDoc`, `signInWithPopup`, `getIdTokenResult`, ...) in try/catch and give user feedback via `toast.error('...')` in pt-BR; log technical detail with `console.error`.
- Never trust the client for authorization: permissions are enforced by the `isAllowed` claim + Firestore rules; UI checks are only UX.
- Never commit secrets: config comes from `VITE_FIREBASE_*` env vars (`.env.local`, git-ignored).
- Cloud Functions (`functions/`): verify the caller's ID token and claims before any privileged action, send no CORS headers unless a browser page really calls the function (then only known origins), use `firebase-functions/logger`, and never return raw `error.message` to the client.

## 5. UI / UX and accessibility

- Tailwind utilities only; keep `dark:` variants in sync with the theme (class `dark` on `documentElement`).
- Every form control has a label (`<label>` or `aria-label`); buttons with icons only need `aria-label`.
- Keyboard navigation works for modals (focus, Escape) and interactive elements; use semantic elements and correct roles — tests query by role/label.
- Respect `prefers-reduced-motion` for heavy animations when touching Framer Motion code.

## 6. Dependencies

- `npm` only; commit `package-lock.json` changes together with `package.json`.
- `npm audit` must report 0 vulnerabilities (root and `functions/`). Prefer upgrading the direct dependency over adding `overrides`; if an override is unavoidable, add a comment in the PR explaining why and when to remove it.
- Never use `npm audit fix --force` blindly — it may downgrade majors (e.g. it suggests `firebase@9`).
- `.npmrc` `min-release-age` blocks freshly published versions; don't bypass it without a reason.
