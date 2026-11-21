# BiletFlow Frontend — Whole-Project Code Review Plan

> **For agentic workers:** Execute with OMC (`oh-my-claudecode:code-reviewer` / `security-reviewer` agents), one agent per review task, run in parallel. Tasks 1–6 are independent; Task 7 depends on all of them. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Produce a severity-ranked, verified code review of this repo against the BiletFlow SRS v0.3, plus a spec-coverage matrix for the web app.

**Architecture:** The repo is the web frontend only (React 19 SPA, React Router 8, Tailwind 4, Vite 8, TS 7). It talks to the FastAPI backend (separate repo) through `src/api/client.ts` using types generated into `src/api/schema.d.ts`. The mobile check-in app and backend are out of scope except where the web app depends on their contract.

**Tech Stack:** React 19, TypeScript ~7.0, Vite 8, Tailwind 4, React Router 8, oxlint, nginx (Docker demo).

**Spec:** `BiletFlow_SRS_Initial_Draft.pdf` (SRS v0.3, provided in the session).

## Global Constraints (from SRS, apply to every task)

- Customer-facing UI: Kazakh and Russian, English as additional locale (§7).
- Prices/fees/refunds in KZT (§7).
- Demo payment records must never be presented as real financial transactions (§4.6).
- Discounts are calculated and validated server-side; Campaign QR links carry an opaque token, never a trusted amount (§4.14, §7).
- Campaign QR must be visually distinct from admission QR (§4.14).
- Event pages should meet WCAG 2.1 AA; seat map needs labels beyond colour (§7).
- Calendar exports preserve the event time zone (§4.11, §7).
- Support-case and history access enforced by role and relationship (§4.13, §4.16, §7) — the UI must not be the only gate, and must not leak data it was not authorised to show.
- Payment-card data never stored by the platform (§7).
- Testing: automated API, interface, payment and QR-validation tests (§9).

## Review Focus (likely to bite, untested today — no test suite exists)

1. Expired/abandoned checkout holds: countdown reaching 0, back-navigation, double-click on "pay" → must not show a valid ticket or double-submit (§4.6).
2. Campaign QR `?c=` token invalid/expired/exhausted → clear message, no client-side discount math (§4.14).
3. Session expiry (401) mid-flow and role changes (attendee → organizer after profile) → user is redirected, not stuck on blank/erroring pages (§4.1).
4. Time zones: event times entered/displayed in the event TZ, not the browser TZ; DST/UTC+5 Kazakhstan offsets (§4.2, §4.11).
5. Stale async responses: rapid filter/search typing or route change between events showing data for the wrong event (useLoad/useDebounced races).

## Baseline (verified 2026-11-21)

- `npm ci` — OK, 0 vulnerabilities.
- `npm run build` (`tsc -b && vite build`) — OK, single 459 kB JS chunk.
- `npm run lint` (oxlint) — OK, no findings.
- Tests — none exist.

---

Each review task produces findings in this shape: `file:line — severity (Critical/High/Medium/Low) — category — what is wrong — concrete failure scenario — suggested fix`. Only report findings verified by reading the code; mark uncertain ones as "Plausible".

### Task 1: API client, auth, routing guards (security lens)

**Files:** `src/api/client.ts`, `src/auth/*`, `src/components/RequireAuth.tsx`, `src/components/RequireRole.tsx`, `src/pages/AuthPages.tsx`, `src/main.tsx`, `src/lib/links.ts`, `vite.config.ts`, `nginx/default.conf.template`, `index.html`
**Spec:** §4.1, §7 (security), Review Focus 3

- [ ] Token storage and transport (localStorage vs cookie, XSS exposure, Authorization header handling).
- [ ] 401/403 handling, refresh/expiry, logout clearing all state.
- [ ] Error parsing of FastAPI responses (422 detail arrays) and network failure.
- [ ] Open-redirect risk in login `?next=`/links; token-in-URL pages (verify-email, reset-password).
- [ ] Route guards vs role model (attendee/organizer/staff/admin); routes reachable without guard.
- [ ] nginx: security headers, SPA fallback, proxy correctness.

### Task 2: Attendee purchase flow

**Files:** `src/pages/EventsPage.tsx`, `src/pages/EventPage.tsx`, `src/pages/OrderPage.tsx`, `src/pages/OrdersPage.tsx`, `src/i18n/payments.ts`
**Spec:** §4.3, §4.4, §4.6, §4.7, §4.9, §4.11, §4.14, UC3, UC6, UC7, UC10; Review Focus 1, 2, 5

- [ ] Quantity limits / sold-out / sale-window / hidden ticket types respected in UI.
- [ ] Promo and `?c=` campaign auto-apply: server-validated, clear rejection messages, totals from server.
- [ ] Simulated payment clearly labelled as demo; hold countdown, double-submit guards, polling cleanup.
- [ ] Ticket display: statuses (valid/checked-in/cancelled/refunded), PDF download, QR rendering.
- [ ] Calendar export (.ics + links) presence and TZ correctness (bonus).
- [ ] Assigned seating UI presence (bonus) — record as coverage, not defect, if absent.

### Task 3: Organizer event setup

**Files:** `src/pages/organizer/{OrganizerHomePage,ProfilePage,EventForm,EventManageLayout,OverviewTab,TicketsTab,PaidSalesTab,StaffTab,eventContext,eventLabels}.tsx|ts`, `src/lib/datetime.ts`
**Spec:** §3.2, §4.2, §4.3, §4.5, §4.8 (staff assignment), §4.16 (phases, duplicate); UC1, UC2, UC12; Review Focus 4

- [ ] Event create/edit validation (dates order, registration window, capacity, visibility public/unlisted/private).
- [ ] Datetime conversion between event TZ and UTC (`datetime.ts`) — correctness, DST, invalid input.
- [ ] Ticket type CRUD: price/quantity validation, editing after sales, delete vs hide.
- [ ] Paid-sales checklist matches §3.2 five steps; fee labelled simulated.
- [ ] Staff assignment and undo permission.
- [ ] Destructive actions (cancel event, delete ticket) confirmed.

### Task 4: Organizer operations and reporting

**Files:** `src/pages/organizer/{AttendeesTab,CampaignsTab,AnalyticsTab,HistoryTab,EventSupportTab}.tsx`
**Spec:** §4.9, §4.14, §4.15, §4.16; UC5, UC10, UC11, UC12

- [ ] Refund/cancel flows: eligibility, confirmation, state refresh.
- [ ] CSV export: escaping, formula injection (`=`, `+`, `-`, `@` prefixes), encoding for Cyrillic.
- [ ] Campaign create: percentage vs fixed KZT bounds, validity dates, max redemptions, applicable ticket types; QR visually distinct.
- [ ] Analytics: required metrics (capacity, sold, remaining, %, gross/discount/refund/net, over time, by type, campaigns, attendance) and filters (event, date range, ticket type).
- [ ] History: filters by date range and activity type; read-only.

### Task 5: Support, notifications, platform admin

**Files:** `src/pages/support/*`, `src/pages/NotificationsPage.tsx`, `src/components/NotificationBell.tsx`, `src/pages/admin/*`
**Spec:** §4.10, §4.12, §4.13; UC9

- [ ] Case creation with categories and context links; status set (Open/In Progress/Waiting for Customer/Resolved); assignment.
- [ ] Polling intervals and cleanup; message rendering safe (no `dangerouslySetInnerHTML` of user content).
- [ ] Admin: search users/events/orders/payments, suspend users/events, reported events, activation records, refunds/failures, fee config, escalated cases, promo activity, report export.

### Task 6: Cross-cutting quality

**Files:** `src/i18n/*`, `src/components/{Layout,kit,ui}.tsx`, `src/hooks/*`, `src/index.css`, `Dockerfile`, `.dockerignore`, `package.json`, `README.md`, `tsconfig*.json`, `.oxlintrc.json`
**Spec:** §7, §8 (Docker), §9 (Testing); Review Focus 5

- [ ] i18n: missing keys across kk/ru/en, hard-coded strings in components, pluralisation, KZT formatting.
- [ ] Accessibility: labels on inputs, button vs link semantics, focus management in dialogs, colour-only status.
- [ ] `useLoad`/`useDebounced`: stale-response races, unmounted setState, error states.
- [ ] Bundle: single 459 kB chunk — route-level code splitting.
- [ ] Docker/README accuracy; absence of tests vs §9.

### Task 7: Synthesis (depends on 1–6)

- [ ] Re-verify every Critical/High finding by reading the cited lines; drop anything not reproducible from code.
- [ ] Dedupe across tasks; rank by severity.
- [ ] Build SRS coverage matrix for web-facing requirements (Done / Partial / Missing / Backend-only).
- [ ] Write report to `docs/reviews/2026-11-21-code-review.md`.
