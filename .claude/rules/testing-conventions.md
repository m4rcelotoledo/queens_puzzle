---
paths:
  - "src/**/*.test.{js,jsx}"
  - "src/setupVitest.js"
  - "functions/**/*.test.js"
---

# Testing Conventions — Queens Puzzle

## 1. Stack and structure

- **Vitest** (globals on) + **jsdom** + `@testing-library/react` + `@testing-library/user-event` + `@testing-library/jest-dom`.
- Tests sit next to the code: `src/**/*.test.{js,jsx}`. Clear, specific `describe`/`it` names (English).
- Global setup: `src/setupVitest.js` — Firebase module mocks (`firebase/app`, `auth`, `firestore`, `analytics`), `matchMedia`, env stubs. In tests `import.meta.env.VITE_APP_VERSION` is `0.0.0-test`.

## 2. Isolation and mocks (MANDATORY)

- Tests are independent and pass in any order. Reset mocks in `beforeEach` (`vi.clearAllMocks()` / `mockReset`), restore spies in `afterEach` (`vi.restoreAllMocks()`).
- Mock external services (Firebase, `localStorage`, audio) with `vi.mock()`; prefer the shared mocks in `src/setupVitest.js` and override per test with `vi.mocked(fn).mockImplementation(...)`.
- Mocks must reflect the real contract. If a change alters what a Firebase call receives or returns, update the mock **and** the expectation — a mock that shields the changed code is a hole.
- When mocking custom hooks (`useAuth`, `useGameData`), return **stable** functions (`vi.fn()` created once) and the same shape the component destructures (see the hook rule in `CLAUDE.md`).

## 3. Async tests and `act(...)` (MANDATORY)

- **No `act(...)` warnings.** Every async state update must be awaited before the test ends.
- In React tests use RTL `waitFor` / `findBy*` — **never `vi.waitFor`** (it does not wrap in `act()`). `vi.waitFor` is fine only in non-React tests (utils, functions).
- For elements that appear after Firestore snapshots, timers or async `setState`, prefer `await screen.findBy*` over `waitFor(() => expect(screen.getBy*(...)))`.
- **No raw sleeps:** never `await new Promise((r) => setTimeout(r, N))` to wait for UI. Wait for the observable final state instead.
- **Await every `userEvent` call** (`await user.click(...)`, `await user.type(...)`). One `const user = userEvent.setup()` per test, reused for all interactions.
- If the test resolves a deferred mock that triggers `setState` (e.g. an `onSnapshot` callback, a `setDoc` promise), wait for the UI to reflect it before the test ends.
- Fake timers (`vi.useFakeTimers({ shouldAdvanceTime: true })` + `userEvent.setup({ advanceTimers: vi.advanceTimersByTime })`) only when the timer itself is the behavior under test; always `vi.useRealTimers()` in `afterEach`.
- `type="number"` / `type="date"` inputs: prefer `fireEvent.change(input, { target: { value: '...' } })` with the full value over typing character by character.

## 4. Browser APIs missing in jsdom

- jsdom has no real viewport/audio/canvas. Stubs for `matchMedia`, `scrollTo`, `ResizeObserver`, `IntersectionObserver`, `AudioContext`, etc. belong in `src/setupVitest.js` — don't scatter `vi.spyOn(window, 'scrollTo').mockImplementation(() => {})` just to silence logs.
- Spy on such an API **only** in tests whose behavior is "it should (not) call X", and assert it.
- Never branch production code on `import.meta.env.MODE === 'test'` to dodge jsdom gaps.

## 5. Dates and timezone (MANDATORY)

- Build dates the way the code and existing tests do (ISO `YYYY-MM-DD`, `T12:00:00` anchoring) — never rely on the machine timezone. CI runs in UTC.
- Date-logic changes need edge cases: Sunday (3 points), Monday week start, month/year boundary, leap year.

## 6. Test quality (MANDATORY)

- **Business rules first:** assert ranking order, scoring, tie-breaks, validations, Firestore payloads (`setDoc` called with...), success/error toasts — not line coverage for its own sake.
- **Prevent regression:** each test must answer "if someone breaks X, does this test fail?". No render-only tests without meaningful assertions.
- **Assert outcomes:** visible text, `toHaveBeenCalledWith`, absence (`queryBy*` + `not.toBeInTheDocument()`), input values after interaction.
- **Queries:** prefer `getByRole` / `getByLabelText` (accessibility contract) over `getByTestId`.
- **Edge cases:** empty input, all-zero times, duplicated names (case-insensitive), loading and error states.
- Keep coverage thresholds (≥ 95% statements/lines/functions). Prefer extending an existing `*.test.*` over creating a new file; to audit a diff use the `test-coverage-on-change` skill.
