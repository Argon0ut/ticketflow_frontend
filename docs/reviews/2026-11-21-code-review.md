# BiletFlow Frontend — Code Review against SRS v0.3

**Date:** 2026-11-21 · **Commit:** `3e7c2b8` · **Scope:** this repo (web app). Backend and mobile app reviewed only where the web app depends on their contract.
**Method:** plan in `docs/superpowers/plans/2026-11-21-code-review.md`; six parallel OMC reviewers (1 security, 5 code), then every High finding re-checked against the source.

## Verdict

**Request changes — but the base is solid.** Build (`tsc -b && vite build`) and lint (`oxlint`) pass, `npm ci` reports 0 vulnerabilities, kk/ru/en dictionaries are complete (466 keys each, type-locked), all prices/discounts come from the server, no raw-HTML sinks exist, demo payments are labelled, and route guards cover every private route.

The main problem is one systemic bug in the shared data hook (`useLoad`) that surfaces as wrong-record actions on several pages, followed by missing tests (SRS §9) and a handful of confirmation/validation gaps on destructive or privileged actions.

| Severity | Count |
|---|---|
| Critical | 0 |
| High | 4 |
| Medium | 17 |
| Low | ~30 (summarised) |

---

## High

### H1. `useLoad` shows the previous record after a URL change, and pages act on it
`src/hooks/useLoad.ts:36-41` returns `state.data`/`state.error` even when `state.key !== key`. Only `EventsPage` and `ProfilePage` check `isLoading`; the other ~49 call sites render `data` whenever it is non-null. React Router reuses the element when only a param changes, so:

- **Organizer event after Duplicate** — `EventManageLayout.tsx:36-39`: navigating to the copy B keeps showing A; tab links and Publish/Cancel use `event.id` = A. `OverviewTab`/`EventForm` local state (editing form seeded once from `initial`) also carries over, so Save can PATCH B with A's values.
- **Support case** — `SupportPages.tsx:186-198`: switching case A→B (back/forward, notification link) shows A's thread with reply/status bound to `c.id` = A; the reply draft carries over.
- **Event page** — `EventPage.tsx:20-24`: A→B keeps A on screen, then `qty`, applied promo/campaign token and preview carry into B's order.
- **Order page** — same pattern for `orderId`.
- If B fails to load, `error && !data` is false, so the error is never shown.

**Fix (once, in the hook):** return `data: state.key === key ? state.data : null` and likewise for `error`; and add `key={id}` on `EventManageLayout`'s `<Outlet>`, `CasePage`, `EventView`, `OrderPage` so per-record local state resets.

### H2. `useLoad` polls can overwrite a newer mutation
`useLoad.ts:19-24` only checks the key, not request order, and `setData` doesn't invalidate in-flight polls. Verified flow: `OrderPage.tsx:74` approves payment → `setData(confirmed)` → an earlier 5 s poll resolves → order flips back to `pending_payment`, Pay buttons re-enable (`busy` is false), a second click gets `order_closed`. Same on support cases (10 s poll vs. status change / new message).
**Fix:** a `seqRef` incremented by each `run` and by `setData`; accept a response only if its sequence is still current. Skip a tick while one is in flight.

### H3. Platform-admin role changes are one click, unconfirmed and racy
`src/pages/admin/AdminPages.tsx:125-133,163` — granting/removing `platform_admin` (or any role) is a checkbox with no confirmation; an admin can remove their own admin role; two quick toggles both compute from the same stale `u.roles` so the second PUT erases the first. Checkboxes aren't disabled in flight. SRS §7 requires admin actions to be auditable — a reason is not captured.
**Fix:** `ConfirmAction` with reason for privileged roles, disable while busy, block self-demotion.

### H4. Open redirect via `?next=` backslash path
`src/pages/AuthPages.tsx:10-12` — `safeNext` rejects `//` but accepts `/\evil.example`, which browsers normalise to `//evil.example`. On register the "continue" link navigates cross-origin (React Router falls back to `location.assign`); on login `navigate(replace)` throws a SecurityError and leaves a blank page.
**Fix:** `const u = new URL(raw, location.origin); return u.origin === location.origin ? u.pathname + u.search + u.hash : '/'`.

---

## Medium

**Security / deployment**
1. Access **and** refresh tokens in `localStorage` (`client.ts:81-99`) with no CSP — any XSS steals a long-lived session. Move refresh token to an HttpOnly cookie (backend change) or at least add a CSP.
2. `nginx/default.conf.template` sends no security headers (CSP, `X-Content-Type-Options`, `frame-ancestors`, `Referrer-Policy`). Note `location /assets/` `add_header` drops inherited headers — repeat them there. Also add `Cache-Control: no-cache` for `index.html`.
3. `.dockerignore` only excludes `node_modules dist .git *.local` — a developer `.env` (e.g. `VITE_API_URL=http://localhost:8010`) is baked into the image and bypasses the nginx proxy; secrets land in build layers. Add `.env`, `.env.*`, `!.env.example`, `.omc`, `docs`.
4. FastAPI 422 bodies (`{detail: [...]}`) aren't parsed (`client.ts:156-158`); every validation failure shows "server error". Same for untranslated codes in `ErrorBox`/`ConfirmAction` (`ui.tsx:18-21`, `kit.tsx:165`) — fall back to the server message.

**Attendee flow**
5. `EventsPage.tsx:42-45` `loadMore`: no in-flight guard, no stale-filter check, no `catch` → duplicates on double click, old-filter page appended after a filter change, unhandled rejection.
6. `EventsPage.tsx:30-34` debounced search captures stale `params`; a category/city change within 300 ms is reverted. Use `setParams(prev => …)`. Back/forward doesn't resync the input or reset `more`.
7. `EventPage.tsx:50-56` campaign `?c=` lookup has no cancel flag — a late response overwrites a promo the user typed or removed.
8. `EventPage.tsx:77-79,117-123` keeps the previous preview on error/selection change — a rejected promo still shows "applied" with the old discounted total and button label.
9. `EventPage.tsx:199` paid ticket types remain selectable when `paid_sales_open` is false (only a notice is shown) — *Plausible*, depends on whether the server sets `on_sale=false`.

**Organizer**
10. `EventForm.tsx:45-65` / `TicketsTab.tsx:39-58` / `CampaignsTab.tsx` — no client-side ordering checks (end > start, registration close ≤ event end, sales window, `valid_until > valid_from`, `max_per_order ≤ quantity`); quantity can be lowered below sold+reserved.
11. `TicketsTab.tsx` — Edit/Delete identical for types with sales; price editable after sales; delete guarded by bare `window.confirm`. Spec says hide, not delete, once sold.
12. `OverviewTab.tsx:42-46` — Unpublish runs immediately even with registrations.
13. `PaidSalesTab.tsx:14` / `payments.ts:37` — checklist item `identity_verified` is labelled "email confirmed"; SRS §3.2 step 2 is identity **and payout** verification. `client.ts:252` hard-codes `accept_terms: true` — send the checkbox value.
14. `HistoryTab.tsx` — `entity_type`/`entity_id` never rendered; SRS §4.16 requires the affected entity.

**Support / admin**
15. Support: staff can only "assign me" (§4.13 says assign); admins have no `all`/escalated view though the API supports it (`client.ts:273`), and the overview "escalated" tile links to unfiltered `/support`.
16. Admin unsuspend user/event, resume paid sales, Reviewed/Dismiss report — no confirmation, no busy guard, no error handling (unhandled rejections).

**Quality**
17. **No tests at all** (SRS §9 expects interface, payment and QR-validation tests). Add `vitest` + Testing Library + `msw`; cover first: `useLoad` races (H1/H2), checkout + promo, simulated payment approve/decline/expiry, token refresh on 401, guards, `safeNext`.

Also Medium-grade but quick: single 459 kB bundle (lazy-load `organizer/*`, `admin/*`, `support/*`); WCAG — no per-route `<title>` (2.4.2), `<dialog>` without `aria-labelledby` (`kit.tsx:68-97`), language switcher `text-slate-400` ≈2.6:1 contrast (`Layout.tsx:68`), `focus:outline-none` leaving only a 1px border change.

---

## Low (summary)

- Network failure during token refresh logs the user out (`client.ts:139-142`); no cross-tab `storage` sync; roles not refreshed on 403.
- Verify/reset tokens stay in the URL/history; `X-Forwarded-Proto $scheme` overwrites the edge scheme; `vite` `host: true` exposes dev proxy on LAN.
- Polling continues in hidden tabs and on resolved/terminal orders and cases; notification unread count drifts between page and bell; `markAllRead` unhandled.
- Hold countdown uses the client clock; `expires_at: null` → 0 makes an order unpayable.
- "Back to event" from an order drops the unlisted/private access key.
- Clipboard copy (event share, campaign link) unhandled on non-HTTPS demo host; `copied` never resets.
- Campaign QR fetch failure shows a pulsing placeholder forever; campaign card omits `valid_from` and applicable ticket types.
- CSV export ignores active filters; escaping / formula injection / BOM are **backend-owned and unverified here** — check the backend writer.
- Analytics `Math.round` shows 100% with 1 remaining; date filters allow `to < from`; date bucketing timezone is backend-defined.
- `dateTime` shows no year/zone name; some views hard-code `Asia/Almaty` instead of the event zone.
- Kazakh `{n}-ден` suffix is wrong for many numbers (`dictionaries.ts:175`); en locale prints "KZT" not "₸" (`currencyDisplay: 'narrowSymbol'`); hard-coded English `aria-label`s ("Sections", "Language"); Pager arrows unlabelled.
- Floating Docker base tags; `.oxlintrc.json` doesn't enable exhaustive-deps (the disable comment in `EventsPage.tsx:33` is inert); `tsconfig.node.json` not strict.
- Orders list fixed at 100 with no pagination; free-cancel uses `window.confirm` vs `ConfirmAction` elsewhere.

---

## SRS coverage (web app)

| SRS | Requirement | Status |
|---|---|---|
| 4.1 | Register, verify email, sign in/out, reset, roles | Done (H4) |
| 4.2 | Create/edit/duplicate/publish/unpublish/cancel, visibility, capacity, reg. window | Done (M10, M12) |
| 4.2 | Preview before publication | **Missing** |
| 4.2 | Images | Partial — one cover image |
| 4.3 | Ticket types, sale window, per-order limit, hide, counts | Done (M11) |
| 4.3.1 | Assigned seating (bonus) | Not implemented |
| 4.4 | Free registration | Done |
| 4.5 | Paid-sales activation checklist, per event, admin suspend | Done (M13) |
| 4.6 | Checkout, hold, server totals, simulated payment labelled | Done (H2, M8) |
| 4.7 | Ticket QR, status, PDF | Done — PDF per order |
| 4.8 | Staff assignment / undo permission (web side) | Done |
| 4.9 | Orders, cancel free, full refunds | Done |
| 4.10 | Notifications | Done (bell drift) |
| 4.11 | Calendar export (bonus) | **Missing** |
| 4.12 | Admin search, suspend, reports, activation, refunds/failures, fees, export | Done (H3, M16). No disputes: the simulated provider has none, and SRS §8 leaves dispute workflows out of the MVP |
| 4.13 | Support cases, context, categories, statuses, thread | Done; assign others / escalated view Partial (M15) |
| 4.14 | Promo + Campaign QR, server validation, results | Done (M7, M8) |
| 4.15 | Organizer analytics + filters | Done |
| 4.16 | Phases, history timeline, filters, duplicate | Done; entity column Missing (M14) |
| 7 | kk/ru/en, KZT | Done |
| 7 | WCAG 2.1 AA | Partial (titles, dialog name, contrast, focus) |
| 8 | Docker deployment | Done (M3) |
| 9 | Automated tests | Partial (M17): 56 website tests, 99 backend API tests |

## Suggested fix order

1. H1 + H2 in `useLoad` (one change, fixes ~6 pages) with tests — this is also the seed of the test suite (M17).
2. H4 `safeNext`, H3 role confirmation.
3. `.dockerignore`, nginx headers, 422 parsing.
4. Checkout polish (M5–M9), organizer validation/confirmations (M10–M13).
5. Spec gaps: event preview, history entity, paid-sales identity item, admin escalated view; then bonus calendar export.

---

## Fix status (branch `fix/review-findings`, 2026-11-21)

Plan: `docs/superpowers/plans/2026-11-21-review-fixes.md`. Scope agreed: High + Medium + tests. A whole-branch re-review found two gaps in the first pass (dot-segment redirect bypass; `setData` crossing keys); both are fixed in `42a1c2d`.

| Finding | Status | Commit(s) |
|---|---|---|
| H1 stale record after URL change | Fixed | `0cece47`, `42a1c2d` |
| H2 poll overwrites mutation | Fixed | `0cece47` |
| H3 admin role changes | Fixed (confirm, self-demotion blocked, per-user serialisation). No audit reason — the API takes none. | `1155091`, `42a1c2d` |
| H4 open redirect | Fixed (backslash and dot-segment forms) | `edd6d2a`, `42a1c2d` |
| M1 tokens in localStorage | Partial — CSP added; moving the refresh token to an HttpOnly cookie needs backend work | `e590de0` |
| M2 nginx headers / M3 .dockerignore | Fixed | `e590de0` |
| M4 422 / untranslated errors | Fixed | `33cfa32`, `47ca6f9` |
| M5–M9 attendee flow | Fixed | `a843603` |
| M10–M13 organizer forms and actions | Fixed. M13 label confirmed: the backend `identity_verified` item needs a verified organizer email and a verified payout account (`payments/service.py`, `_checklist`) | `eae6ce9` |
| M14 history entity, M15 assign/escalated view | Out of scope (spec features) | — |
| M16 admin confirmations | Fixed | `1155091` |
| M17 tests | Partial — 56 tests (hooks, redirect, client, dialogs, admin, attendee, organizer, layout, simulated payment: approve, decline, server-side expiry, hold at 0:00, expired order, cancel). Not yet: guards, token refresh success | `b4894a1` …, `OrderPage.test.tsx` |
| Bundle / WCAG quick items | Fixed; failed lazy chunks show a reload prompt | `8e3f504`, `66b8af5` |

Also fixed while there: refresh no longer logs out on network errors or 5xx; email tokens stripped from the URL; polling pauses in hidden tabs and stops on terminal orders.

**Verified:** `npm test` (50), `npm run build`, `npm run lint`; Docker image built and run — security headers present on shell, routes, assets and `/api`; headless Chrome renders home, login, 404 and guarded routes with no CSP violations or uncaught errors. **Not verified:** end-to-end flows against the real backend (it was not available) — run the core flow (duplicate event, Campaign QR checkout, simulated payment, admin roles) before the demo.
