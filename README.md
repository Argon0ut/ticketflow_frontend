# BiletFlow Frontend

Website for **BiletFlow** (SRS v0.3): attendees browse events and get QR tickets, organizers run
their events, everyone talks through support cases, and platform admins moderate.

**Stack:** React 19 · TypeScript · Vite · Tailwind CSS · React Router. API types are generated from
the backend's OpenAPI schema.

| Repo | What |
| --- | --- |
| this repo | Website |
| [ticketflow_backend](https://github.com/Argon0ut/ticketflow_backend) | FastAPI API, emails, PDFs |
| [ticketflow_mobile](https://github.com/Argon0ut/ticketflow_mobile) | Phone app: this website in a WebView, plus the Event Admin check-in app |

## Run

Start the backend first (see its README; it listens on `:8010`), then:

```bash
npm install
cp .env.example .env.local     # optional; defaults already point at :8010
npm run dev                    # http://localhost:3000
```

Port 3000 matters: the backend's `WEB_BASE_URL` is `http://localhost:3000`, so links in emails
(confirm email, reset password, order, Campaign QR) open this site. To open it from a phone,
set `WEB_BASE_URL=http://<mac-lan-ip>:3000` in the backend `.env` and browse to that address.

Demo accounts from the backend seed (password `password123`): `attendee@biletflow.kz`,
`organizer@biletflow.kz`, `staff@biletflow.kz`, `admin@biletflow.kz`. Locally, all emails land in
Mailpit at http://localhost:8025.

## Share with friends (ngrok)

Run the backend and `npm run dev` as above, then in another terminal:

```bash
npm run tunnel     # ngrok http 3000; once: ngrok config add-authtoken <your token>
```

Send the `https://….ngrok-free.app` address it prints. The site and its `/api` go through the same
tunnel, so nothing else needs configuring. ngrok shows visitors a one-time warning page; they click
**Visit Site**. For email links (verify email, tickets, Campaign QR) to open the tunnel too, set the
backend's `WEB_BASE_URL` to that address and restart the backend; the free address changes on every
`ngrok` start. Anyone with the link can sign in with the demo accounts, so stop the tunnel when done.

## Docker (demo deployment)

The image builds the site and serves it with nginx, which proxies `/api` to the backend, so the
browser talks to a single origin. Start the backend stack with `docker compose up -d` in
`ticketflow_backend` first, then join its network (the default upstream is its `api` service):

```bash
docker build -t biletflow-web .
docker run --rm -p 3000:80 --network biletflow_default biletflow-web
```

Open http://localhost:3000. For a backend running elsewhere, pass
`-e API_UPSTREAM=http://<host>:<port>` instead of `--network`.

nginx sends a Content-Security-Policy that only allows API calls to the same origin (`/api`).
If you build with a cross-origin `VITE_API_URL`, add that origin as `connect-src` in
`nginx/default.conf.template`. `.env` files are excluded from the build context; pass build
settings explicitly instead.

## Scripts

```bash
npm run dev        # dev server with /api proxied to the backend
npm run build      # typecheck + production build to dist/
npm run lint       # oxlint
npm test           # vitest (unit and page tests, API mocked)
npm run gen:api    # regenerate src/api/schema.d.ts from the running backend
```

## What is here

**Attendees**

| Route | Page | SRS |
| --- | --- | --- |
| `/` | Events with text, city and category filters | 4.2 |
| `/events/:id` | Details, refund policy, ticket selection, promo code, `?c=` Campaign QR auto-apply, server totals, ask the organizer, report the event | 4.3, 4.4, 4.13, 4.14 |
| `/register`, `/login`, `/forgot-password` | Account | 4.1 |
| `/verify-email?token=`, `/reset-password?token=` | Targets of the backend's email links | 4.1 |
| `/orders`, `/orders/:id` | My orders; simulated payment with a hold countdown (approve or decline), QR tickets refreshed every 5 s, PDF, cancel free registrations, refund status, ask about the order | 4.6, 4.7, 4.9 |

**Organizers** (`/organizer`; users without the role first fill in the organizer profile, which grants it)

| Route | Page | SRS |
| --- | --- | --- |
| `/organizer` | Dashboard by phase (draft / upcoming / active / completed / cancelled) | 4.16 |
| `/organizer/profile` | Organizer profile and payout account (masked; verification is simulated) | 4.1 |
| `/organizer/events/new` | Create a draft event (times entered in the event's time zone) | 4.2 |
| `/organizer/events/:id` | Overview: publish, unpublish, duplicate, cancel, share link (with access key for unlisted/private), cover upload, edit | 4.2 |
| `…/tickets` | Ticket types with price and available / reserved / issued / checked-in / cancelled / refunded counts; add, edit, hide, delete | 4.3 |
| `…/paid-sales` | Paid sales activation checklist, terms, simulated activation fee, suspension notice | 4.5 |
| `…/attendees`, `…/orders` | Search and filters, CSV export, cancel free registrations, refund paid orders | 4.9 |
| `…/staff` | Event Admins for the mobile app, undo permission | 4.8 |
| `…/campaigns` | Promo codes with Campaign QR (SVG preview, PNG download), enable/disable, exact results | 4.14 |
| `…/analytics` | Capacity, sold, revenue (gross, discounts, refunds, net, processing fees, estimated payout), tickets per day, by ticket type, campaigns, attendance | 4.15 |
| `…/history` | Activity timeline with date and action filters | 4.16 |
| `…/support` | Attendee cases about this event | 4.13 |

**Everyone signed in**

| Route | Page | SRS |
| --- | --- | --- |
| `/support`, `/support/new`, `/support/:id` | Cases, async thread (refreshed every 10 s), status, assignment, escalation | 4.13 |
| `/notifications` | In-app notifications; unread counter in the header | 4.10 |

**Platform admins** (`/admin`): overview counters, users (suspend, roles), events (suspend, reported
filter), reports, orders, payments (status and type filters, CSV), paid sales activations (suspend,
resume), refunds, promo campaigns, fee settings, CSV exports. SRS 4.12.

Kazakh, Russian and English UI (`src/i18n/`).

**Payments are simulated.** No card details are collected and no money moves: the buyer (or the
organizer paying the activation fee) picks whether the simulated provider approves or declines, and
every payment screen says so. Paid tickets go on sale once the organizer activates paid sales for
the event; the seeded "Almaty Jazz Night" is already activated.

## Layout

```
src/
  api/client.ts     fetch wrapper: token refresh on 401, typed endpoints, authenticated downloads
  api/schema.d.ts   generated from the backend OpenAPI (do not edit)
  auth/             session context
  i18n/             kk / ru / en dictionaries and provider
  i18n/workspace.ts organizer, support, notification and admin strings
  i18n/payments.ts  checkout, paid sales, refund, payout and admin payment strings
  components/       layout, route and role guards, UI primitives (ui.tsx, kit.tsx)
  hooks/            data loading with stale-response protection and polling; debounce
  lib/datetime.ts   event time zone ↔ datetime-local conversion
  lib/nativeApp.ts  inside the phone app: downloads and "Copy" go to the app (share sheet, clipboard)
  pages/            attendee screens; organizer/, support/, admin/
```

## Not built yet

SRS bonus features: assigned seating, `.ics` calendar export, GA4 analytics, support attachments,
a real payment provider.
