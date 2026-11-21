# Review Fixes Implementation Plan (High + Medium + tests)

> **For agentic workers:** execute task-by-task with OMC (`oh-my-claudecode:executor` per task, `oh-my-claudecode:code-reviewer` gate after each, `oh-my-claudecode:verifier` at the end). Steps use `- [ ]`. On approval, copy this file to `docs/superpowers/plans/2026-11-21-review-fixes.md` and work on branch `fix/review-findings`.

## Context

The 2026-11-21 review (`docs/reviews/2026-11-21-code-review.md`) found 4 High and 17 Medium issues in the BiletFlow web app, and no tests (SRS §9 expects interface/payment/QR tests). The worst bug is systemic: `useLoad` shows the previous record after a URL change and lets an older poll overwrite a newer mutation, so pages act on the wrong event/case/order and a paid order flips back to unpaid. This plan fixes all High + Medium items, adds a Vitest suite that pins each High fix, and folds in Lows that live in the same lines. Goal: demo-safe frontend, `npm run build && npm run lint && npm test` green.

**Out of scope (follow-ups, listed in the review):** spec features not built yet (event preview, .ics calendar, history entity column, admin escalated view / assign-to-others); backend-only changes (refresh token in HttpOnly cookie, CSV escaping/BOM); remaining Lows.

**Stack:** React 19, TS ~7.0, Vite 8, React Router 8, Tailwind 4. Spec: `BiletFlow_SRS_Initial_Draft.pdf` (v0.3).

## Global Constraints

- Every new user-facing string goes into **ru, kk and en** (`src/i18n/dictionaries.ts`, `workspace.ts`, `payments.ts`; kk/en are type-locked to ru keys, so a missing key fails `tsc`).
- Discounts/totals stay server-computed; never add client money math.
- Demo payments stay labelled (`pay.demo`).
- No new runtime dependencies. Dev deps only: `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`.
- Reuse existing pieces: `ConfirmAction` (`src/components/kit.tsx`), `ErrorBox`/`Button` (`src/components/ui.tsx`), `useI18n` (`src/i18n/context.ts`), `api`/`ApiError` (`src/api/client.ts`), `optionalZonedToIso`/`zonedToIso` (`src/lib/datetime.ts`).
- Tests mock the API with `vi.mock('../api/client', …)`; no network.

## Review Focus (pinned by tests below)

1. Route param change while a request is in flight (event A → B, case A → B) → new record or spinner, never the old one. → Task 2 tests.
2. Poll response that started before a mutation resolves after it → mutation wins. → Task 2 tests.
3. `?next=/\evil.example`, `?next=https://x`, `?next=//x` → `/`. → Task 3 tests.
4. Double-click "load more" / filter change mid-request → no duplicates, no old-filter items. → Task 7 test.
5. Rejected promo after a valid preview → "applied" notice and old total disappear. → Task 7 test.

---

### Task 1: Test harness

**Files:** Modify `package.json`, `vite.config.ts`, `tsconfig.app.json` (add `vitest/globals` types if used); Create `src/test/setup.ts`, `src/test/render.tsx`.

**Produces:** `renderWithProviders(ui: ReactElement, opts?: { route?: string; path?: string }): RenderResult` — wraps in `I18nProvider` (locale `en` via `localStorage` stub) and a `MemoryRouter` + `Routes`/`Route path={opts.path}`. Auth: tests mock `../auth/context` `useAuth`.

- [ ] Install dev deps; add `"test": "vitest run"` and `"test:watch": "vitest"`.
- [ ] `vite.config.ts`: `test: { environment: 'jsdom', setupFiles: ['src/test/setup.ts'] }` (setup imports `@testing-library/jest-dom/vitest`).
- [ ] Smoke test `src/test/smoke.test.tsx`: renders `<Spinner/>` via `renderWithProviders`, expects role `status`.
- [ ] Run `npm test` → 1 passing; `npm run build` still OK.
- [ ] Commit `test: add vitest + testing-library harness`.

### Task 2: Fix `useLoad` (H1, H2) and reset per-record state

**Files:** Modify `src/hooks/useLoad.ts`; key the record views in `src/pages/organizer/EventManageLayout.tsx`, `src/pages/support/SupportPages.tsx` (`CasePage`), `src/pages/EventPage.tsx` (`EventView`), `src/pages/OrderPage.tsx`; Test `src/hooks/useLoad.test.tsx`.

**Produces (signature unchanged):** `useLoad<T>(load, key, pollMs?) → { data: T|null; error: unknown; isLoading: boolean; reload(): void; setData(d: T): void }` with new guarantees:
- `data`/`error` are `null` whenever `state.key !== key` (old record never rendered under a new key; a failed new key shows its error).
- A `seqRef` is bumped by every `run` and by `setData`; a response is applied only if its seq is still the latest for that key. A poll tick is skipped while a request is in flight.
- Polling pauses while `document.hidden` and runs one fetch on `visibilitychange` → visible (Low folded in).

- [ ] **Failing tests** in `useLoad.test.tsx` (`renderHook`, deferred promises, `vi.useFakeTimers`):
  - `drops previous data when key changes`: key A resolves `{id:'A'}`; rerender key B (pending) → `data === null`, `isLoading === true`.
  - `shows error of new key`: A resolves, B rejects → `error` set, `data === null`.
  - `setData wins over older in-flight poll`: poll request starts (pending), `setData({v:2})`, then poll resolves `{v:1}` → `data.v === 2`.
  - `later request wins over earlier same-key request`: `reload()` twice, resolve second then first → data from second.
  - `no overlapping polls`: pending request + advance 3× pollMs → loader called once.
- [ ] Run `npx vitest run src/hooks` → FAIL.
- [ ] Implement in `useLoad.ts`.
- [ ] Key per-record views so local state resets: pattern `export function CasePage(){ const { caseId = '' } = useParams(); return <CaseView key={caseId} caseId={caseId}/> }`; same for `OrderPage` (`key={orderId}`), `EventPage` (`<EventView key={`${event.id}:${campaignToken}`}…>`), and `<Outlet key={event.id} context={context}/>` in `EventManageLayout`.
- [ ] `OrderPage`: pass `pollMs` only while `status` is `pending_payment` or `confirmed` (stop on cancelled/expired/refunded).
- [ ] Page test `src/pages/support/CasePage.test.tsx`: navigate `/support/A` → `/support/B` with B pending → thread A text not in document; spinner shown.
- [ ] Run `npm test` → PASS; commit `fix: useLoad never shows a stale record or lets an old poll win`.

### Task 3: Open redirect (H4)

**Files:** Modify `src/lib/links.ts`, `src/pages/AuthPages.tsx:10-12`; Test `src/lib/links.test.ts`.

**Produces:** `safeNext(raw: string | null, origin = window.location.origin): string` in `links.ts` — `new URL(raw, origin)`; return `pathname + search + hash` only if `u.origin === origin` and `raw` starts with `/` and contains no `\` or control chars; else `'/'`. `AuthPages` imports it.

- [ ] Tests: `/orders/1?x=1#a` → same; `/\evil.example`, `//evil.example`, `https://evil.example`, `/%5Cevil.example` (after `URLSearchParams` decoding → `/\evil.example`), `javascript:alert(1)`, `null`, `''` → `/`.
- [ ] FAIL → implement → PASS. Also strip `?token=` from the URL after reading it on verify/reset pages with `window.history.replaceState(null, '', location.pathname)` (Low, same file).
- [ ] Commit `fix: reject cross-origin and backslash ?next= redirects`.

### Task 4: Shared confirm dialog + API error messages (H3 prerequisite, M4, a11y)

**Files:** Modify `src/components/kit.tsx`, `src/components/ui.tsx`, `src/api/client.ts`, `src/i18n/I18nProvider.tsx`, `src/i18n/context.ts`; Test `src/components/kit.test.tsx`, `src/api/client.test.ts`.

**Produces:**
- `ConfirmDialog({ open, onClose, title, description?, reasonLabel?, reasonRequired?, variant?, onConfirm }: …)` — controlled; extracted from `ConfirmAction`, which now renders a `Button` + `ConfirmDialog`. Dialog gets `aria-labelledby` (via `useId`) and ignores `cancel` (Esc) while busy.
- `I18n.errorText(e: unknown): string` — translation of `error.<code>` if present; else `ApiError.message` if it isn't the generic `HTTP nnn`; else `error.server`. `ErrorBox` and `ConfirmDialog` use it (replaces `tError(code)` there).
- `client.ts` `raw()`: if `json.error` missing and `res.status === 422 && Array.isArray(json.detail)` → `ApiError('validation_error', detail.map(d => d.msg).join('; '), 422)`. `refresh()`: on network error rethrow `ApiError('network')` instead of `setTokens(null)`; clear tokens only on a non-OK response.

- [ ] Tests: dialog has accessible name = title; Esc while busy keeps it open; unknown error code shows server message; 422 `{detail:[{msg:'too short'}]}` → `code==='validation_error'`, message `'too short'`; refresh network failure keeps tokens (mock `fetch`).
- [ ] FAIL → implement → PASS → commit `fix: accessible ConfirmDialog, readable API errors, keep session on network blips`.

### Task 5: Admin actions (H3, M16)

**Files:** Modify `src/pages/admin/AdminPages.tsx` (users ~120-175, events ~225-240, reports ~262-316), `src/pages/admin/AdminPaymentPages.tsx` (~168-180); i18n keys in `workspace.ts`; Test `src/pages/admin/AdminUsers.test.tsx`.

**Consumes:** `ConfirmDialog`, `ConfirmAction`, `errorText` (Task 4); `useAuth().user.id`.

- [ ] Role toggles: per-user `pendingId` disables that user's checkboxes while a request runs; the next role set is computed from the row returned by the last response (not the stale `u.roles`). Toggling `platform_admin` (grant or revoke) opens `ConfirmDialog` (`admin.roleConfirmTitle`, body names the user and role). The `platform_admin` checkbox is disabled on the signed-in admin's own row (`admin.cannotDemoteSelf` hint).
- [ ] Unsuspend user/event, resume paid sales, mark report reviewed/dismiss: use `ConfirmAction` (`variant="secondary"`, no reason required); errors surface via its dialog. No bare `async` onClick remains in these files.
- [ ] Tests: clicking own `platform_admin` is impossible (disabled); granting `platform_admin` to another user calls `api.setRoles` only after Confirm; two rapid toggles on one user → second checkbox disabled until first resolves.
- [ ] `npm test` PASS → commit `fix: confirm privileged admin actions and serialise role changes`.

### Task 6: Deployment hardening (M2, M3)

**Files:** Modify `.dockerignore`, `nginx/default.conf.template`, `Dockerfile` (pin base tags to current patch versions).

- [ ] `.dockerignore`: add `.env`, `.env.*`, `!.env.example`, `.omc`, `docs`, `coverage`.
- [ ] nginx server-level `add_header … always`: `Content-Security-Policy "default-src 'self'; img-src 'self' data: blob: https:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"`, `X-Content-Type-Options nosniff`, `Referrer-Policy strict-origin-when-cross-origin`. Repeat them inside `location /assets/` (its `add_header` drops inherited ones). `location /` adds `Cache-Control "no-cache"` for the shell. CSP has no `connect-src` override, so a cross-origin `VITE_API_URL` build must add it — note this in README's Docker section.
- [ ] Verify: `docker build -t biletflow-web .` then `docker run --rm -d -p 3001:80 -e API_UPSTREAM=http://127.0.0.1:9 biletflow-web` and `curl -sI localhost:3001/ localhost:3001/assets/<file>.js` → headers present on both; open the app in a browser, console shows no CSP violations. If Docker is unavailable, run `nginx -t` in `nginx:1.27-alpine` with the rendered template.
- [ ] Commit `chore: tighten docker context and add nginx security headers`.

### Task 7: Attendee flow (M5–M9)

**Files:** Modify `src/pages/EventsPage.tsx`, `src/pages/EventPage.tsx`; Test `src/pages/EventsPage.test.tsx`, `src/pages/EventPage.test.tsx`.

- [ ] `EventsPage`: `setParam` uses `setParams(prev => …)`; `more` reset in an effect on the filter key `JSON.stringify([q, city, category])`; `search` resyncs from `q` when `q` changes externally; `loadMore` has a `loadingMore` flag (button disabled), captures the filter key at start and drops the page if it changed, and shows `ErrorBox` on failure. Remove the inert `eslint-disable` comment.
- [ ] `EventPage` (`EventView`): campaign effect gets a `cancelled` flag and doesn't overwrite a promo the user applied/removed after it started; `setPreview(null)` when `bodyKey` changes and on preview error; on an `ApiError` whose code starts with `promo_`, clear `applied` and show it as `promoError`; ticket row `disabled ||= tt.price > 0 && !event.paid_sales_open`; after order creation `navigate(…, { replace: true })`.
- [ ] Tests: double-click "load more" → `api.events` called once for that offset; filter change while page pending → old page not appended; preview rejects with `promo_expired` → "applied" notice gone, error shown; paid type with `paid_sales_open:false` → its `+` button disabled.
- [ ] `npm test` PASS → commit `fix: attendee list, promo and preview races`.

### Task 8: Organizer setup (M10–M13)

**Files:** Create `src/lib/validate.ts`; Modify `src/pages/organizer/EventForm.tsx`, `TicketsTab.tsx`, `CampaignsTab.tsx`, `OverviewTab.tsx`, `PaidSalesTab.tsx`, `src/api/client.ts:251`, i18n (`payments.ts` label `paid.check.identity_verified`, new `org.validate.*` keys); Test `src/lib/validate.test.ts`, `src/pages/organizer/TicketsTab.test.tsx`.

**Produces:** `firstOrderError(checks: Array<[from: string, to: string, key: MessageKey]>): MessageKey | null` — returns the key of the first pair where both `datetime-local` strings are non-empty and `from >= to` (same zone, so string compare is valid).

- [ ] `validate.test.ts`: empty values skipped; equal → error; `2026-05-01T10:00` vs `2026-05-01T09:00` → key; all ordered → null.
- [ ] Forms call it before submit and show `<ErrorBox>`-style message with the translated key: EventForm (start<end, regOpen<regClose, regClose≤end), TicketTypeForm (salesStart<salesEnd; also `max_per_order ≤ quantity`), CampaignForm (validFrom<validUntil).
- [ ] `TicketsTab`: when editing, quantity `min={tt.sold + tt.reserved}`; if `tt.sold + tt.reserved > 0`: price field disabled with hint `org.tt.priceLocked`, and Delete is replaced by a Hide/Show toggle (`is_hidden`); Delete (no sales) uses `ConfirmAction` instead of `window.confirm`.
- [ ] `OverviewTab`: Unpublish via `ConfirmAction` with `org.unpublishBody` naming `event.registered`; clipboard copy wrapped in try/catch (fallback: select the input) and `copied` resets after 2 s.
- [ ] `PaidSalesTab`: relabel `identity_verified` to "identity and payout verified" (ru/kk/en) and add fix link to `/organizer/profile`; `api.activatePaidSales(eventId, outcome, acceptTerms: boolean)` sends `accept_terms: acceptTerms`; tab passes `accepted`.
- [ ] TicketsTab test: type with `sold: 2` shows no Delete button and a disabled price input.
- [ ] `npm test` PASS → commit `fix: organizer form validation and safer destructive actions`.

### Task 9: Performance + accessibility (M17 remainder)

**Files:** Modify `src/main.tsx`, `src/components/Layout.tsx:64-68`, `src/components/ui.tsx` (`Field`), `src/components/kit.tsx` (`Select`, `TextArea`), top-level pages for titles.

- [ ] Route-level code splitting: `organizer/*`, `admin/*`, `support/*` page modules via `React.lazy` + one `<Suspense fallback={<Spinner/>}>` around the routed outlet. Expect `vite build` to emit several chunks; main chunk well under the current 459 kB.
- [ ] Page titles: add `PageTitle({ title }: { title: string })` in `ui.tsx` rendering React 19 `<title>{title} · BiletFlow</title>`; use it on each top-level page with an existing heading key.
- [ ] Language switcher inactive text `text-slate-600` (≥4.5:1) and `lang={l.code}`; replace `focus:outline-none` with `focus-visible:ring-2 focus-visible:ring-indigo-500` on inputs/selects/textareas; localise hard-coded `aria-label`s ("Sections", "Language") and Pager arrows (`common.prevPage`/`common.nextPage`).
- [ ] Test: `renderWithProviders(<Layout/>)` → language buttons have `lang`; build output shows >1 JS chunk.
- [ ] Commit `perf,a11y: split routes, page titles, contrast and focus`.

### Task 10: Final verification

- [ ] `npm run build && npm run lint && npm test` → all green; record chunk sizes.
- [ ] With the backend running (`ticketflow_backend`, demo seed), `npm run dev` and walk the core flow in the browser: organizer duplicates an event → actions target the copy; attendee applies Campaign QR `?c=`, approves simulated payment → order stays confirmed across polls; admin cannot remove own admin role; `/login?next=/%5Cevil.example` lands on `/`.
- [ ] Update `docs/reviews/2026-11-21-code-review.md` with a "Fixed in" column/section per finding; update README Scripts with `npm test`.
- [ ] Whole-branch review with `oh-my-claudecode:code-reviewer`; then `superpowers:finishing-a-development-branch`.

## Verification summary

`npm test` (unit + page tests pin H1–H4 and the five Review Focus cases), `npm run build` (tsc catches missing kk/en keys), `npm run lint`, Docker header check (Task 6), and the manual end-to-end walk in Task 10.
