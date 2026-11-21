// Fills a local BiletFlow backend with realistic mock data through its REST API, so orders,
// payments, tickets, check-ins, audit history and analytics all come from the backend's own rules.
// Run via `npm run seed:demo` (which first creates the users with users.py).
//
// Env: SEED_API (default http://localhost:8010/api/v1), SEED_DB_CONTAINER (biletflow-postgres-1),
// SEED_EVENTS_PER_ORGANIZER (5), SEED_RANDOM (seed number, default 7).
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const API = process.env.SEED_API ?? 'http://localhost:8010/api/v1'
const DB_CONTAINER = process.env.SEED_DB_CONTAINER ?? 'biletflow-postgres-1'
const PER_ORGANIZER = Number(process.env.SEED_EVENTS_PER_ORGANIZER ?? 5)
const accounts = JSON.parse(readFileSync(process.argv[2] ?? 0, 'utf8'))
const PASSWORD = accounts.password

// ---------- deterministic randomness ----------
let state = Number(process.env.SEED_RANDOM ?? 7) >>> 0
const rand = () => {
  state = (state + 0x6d2b79f5) >>> 0
  let t = state
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const int = (a, b) => a + Math.floor(rand() * (b - a + 1))
const pick = (xs) => xs[Math.floor(rand() * xs.length)]
const chance = (p) => rand() < p
const shuffle = (xs) => xs.map((x) => [rand(), x]).sort((a, b) => a[0] - b[0]).map((p) => p[1])

// ---------- HTTP ----------
const stats = { calls: 0, failures: {} }
async function call(token, method, path, body) {
  stats.calls++
  const res = await fetch(API + path, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (res.status === 204) return null
  const json = await res.json().catch(() => null)
  if (!res.ok) {
    const code = json?.error?.code ?? `http_${res.status}`
    throw Object.assign(new Error(`${method} ${path} → ${res.status} ${code}: ${json?.error?.message ?? JSON.stringify(json?.detail ?? '')}`), { code })
  }
  return json
}
// Expected business refusals (sold out, promo exhausted, …) are counted, not fatal.
async function attempt(fn) {
  try {
    return await fn()
  } catch (e) {
    if (!e.code) throw e
    stats.failures[e.code] = (stats.failures[e.code] ?? 0) + 1
    return null
  }
}
async function pool(items, size, fn) {
  const queue = [...items]
  await Promise.all(Array.from({ length: size }, async () => {
    while (queue.length) await fn(queue.shift())
  }))
}

const tokens = new Map()
async function login(email) {
  if (!tokens.has(email)) {
    const s = await call(null, 'POST', '/auth/login', { email, password: PASSWORD })
    tokens.set(email, s.access_token)
  }
  return tokens.get(email)
}

// ---------- content ----------
const CITIES = [
  { city: 'Almaty', tz: 'Asia/Almaty', venues: [['Kazakh Philharmonic', 'Kaldayakov St 35'], ['SmArt.Point', 'Dostyk Ave 136'], ['Almaty Arena', 'Momyshuly St 2/9'], ['Esentai Mall Hall', 'Al-Farabi Ave 77/8'], ['Abay Opera House', 'Kabanbay Batyr St 110']] },
  { city: 'Astana', tz: 'Asia/Almaty', venues: [['Astana Arena', 'Turan Ave 48'], ['Palace of Peace', 'Tauelsizdik Ave 57'], ['Astana Hub', 'Mangilik El Ave 55/8'], ['Barys Arena', 'Turan Ave 57']] },
  { city: 'Shymkent', tz: 'Asia/Almaty', venues: [['Shymkent Arena', 'Tauke Khan Ave 5'], ['City Drama Theatre', 'Kazybek Bi St 10']] },
  { city: 'Karaganda', tz: 'Asia/Almaty', venues: [['Karaganda Concert Hall', 'Bukhar Zhyrau Ave 33'], ['Shakhtyor Stadium', 'Erubaev St 2']] },
  { city: 'Aktobe', tz: 'Asia/Aqtobe', venues: [['Aktobe Philharmonic', 'Abilkayir Khan Ave 51']] },
]
const TITLES = {
  concert: ['Jazz Night', 'Dombra Fusion Live', 'Symphony Under the Stars', 'Indie Rock Evening', 'Q-Pop Showcase', 'Piano Classics'],
  conference: ['DevFest', 'Fintech Summit', 'Data & AI Conference', 'Product Leaders Forum', 'GreenTech Kazakhstan'],
  education: ['Startup Bootcamp', 'Public Speaking Workshop', 'Intro to Machine Learning', 'UX Research Masterclass'],
  sports: ['City Half Marathon', 'Basketball Cup Final', 'Kokpar Exhibition Match', 'Futsal Championship'],
  theatre: ['Abai: The Musical', 'Chekhov Shorts', 'Improv Comedy Night', 'Stand-up Evening'],
  festival: ['Nauryz Street Festival', 'Food Truck Fest', 'Steppe Music Festival', 'Kids Science Festival'],
  meetup: ['Developer Meetup', 'Founders Breakfast', 'Women in Tech Meetup', 'Board Games Night'],
  exhibition: ['Contemporary Art Exhibition', 'Photo Exhibition: Steppe Light', 'Auto Show', 'Book Fair'],
}
const PAID_TIERS = {
  concert: [['Standard', 6000, 12000], ['VIP', 15000, 30000], ['Balcony', 4000, 7000]],
  conference: [['Full pass', 25000, 60000], ['Day pass', 12000, 25000], ['Student', 3000, 8000]],
  education: [['Participant', 8000, 20000], ['Early bird', 5000, 12000]],
  sports: [['Tribune', 2500, 6000], ['Sector A', 6000, 12000], ['Family (4)', 10000, 18000]],
  theatre: [['Parterre', 6000, 14000], ['Amphitheatre', 3500, 7000]],
  festival: [['Day ticket', 3000, 8000], ['Weekend pass', 7000, 15000]],
  meetup: [['Supporter', 2000, 5000]],
  exhibition: [['Adult', 2000, 5000], ['Student', 1000, 2500]],
}
const FREE_TIERS = { default: ['General admission', 'Student'] }
const PHASES = ['upcoming', 'upcoming', 'upcoming', 'upcoming', 'upcoming', 'upcoming', 'active', 'completed', 'completed', 'completed', 'cancelled', 'draft']

const round500 = (n) => Math.round(n / 500) * 500
const iso = (d) => new Date(d).toISOString()
const H = 3600_000
const D = 24 * H

function eventPlan(i, organizer) {
  const category = pick(Object.keys(TITLES))
  const where = pick(CITIES)
  const [venue_name, venue_address] = pick(where.venues)
  const phase = PHASES[i % PHASES.length] === 'upcoming' ? pick(PHASES) : PHASES[i % PHASES.length]
  const paid = category === 'meetup' ? chance(0.2) : chance(0.7)
  const hours = category === 'festival' || category === 'conference' ? int(6, 10) : int(2, 4)
  const now = Date.now()
  // Events that must be in the past are created live (publishing needs a future end) and
  // moved back afterwards by the backdating step.
  const start = phase === 'upcoming' || phase === 'cancelled' || phase === 'draft'
    ? Math.floor((now + int(2, 80) * D) / H) * H + int(9, 14) * H
    : now - H
  return {
    organizer,
    phase,
    paid,
    category,
    backdateDays: phase === 'completed' ? int(6, 75) : 0,
    body: {
      title: `${where.city} ${pick(TITLES[category])}${chance(0.3) ? ' 2026' : ''}`,
      description: `${pick(['An evening of', 'A day of', 'Join us for', 'Do not miss'])} ${category} in ${where.city}. Mock event generated for testing BiletFlow.`,
      category,
      venue_name,
      venue_address,
      venue_city: where.city,
      timezone: where.tz,
      starts_at: iso(start),
      ends_at: iso(start + (phase === 'active' ? 10 * H : hours * H)),
      visibility: chance(0.85) ? 'public' : pick(['unlisted', 'private']),
      refund_policy: paid ? pick(['Full refund until 48 hours before the event.', 'Refunds within 7 days of purchase.', 'No refunds; tickets can be transferred by request.']) : '',
    },
  }
}

function ticketTypes(plan, soldOutTrap) {
  if (!plan.paid) {
    const n = int(1, 2)
    return FREE_TIERS.default.slice(0, n).map((name, i) => ({ name, price: 0, quantity: soldOutTrap ? 12 : int(40, 200), max_per_order: 4, sort_order: i }))
  }
  return PAID_TIERS[plan.category].slice(0, int(2, 3)).map(([name, lo, hi], i) => ({
    name,
    price: round500(lo + rand() * (hi - lo)),
    quantity: soldOutTrap ? 10 : int(30, 160),
    max_per_order: int(4, 8),
    sort_order: i,
  }))
}

// ---------- main ----------
const summary = { events: 0, published: 0, orders: 0, confirmed: 0, declined: 0, abandoned: 0, refunds: 0, cancellations: 0, checkIns: 0, campaigns: 0, cases: 0, messages: 0, reports: 0 }

async function main() {
  await call(null, 'GET', '/events?limit=1').catch((e) => {
    throw new Error(`Backend not reachable at ${API} (${e.message}). Start it first.`)
  })

  const organizers = ['organizer@biletflow.kz', ...accounts.organizers]
  const buyers = ['attendee@biletflow.kz', ...accounts.attendees]
  const staffPool = ['staff@biletflow.kz', ...accounts.staff]
  // A few at a time: the backend's DB pool (5 + 10 overflow) times out under ~70 parallel logins.
  await pool([...organizers, ...buyers, ...staffPool], 4, (e) => attempt(() => login(e)))
  const canLogin = (e) => tokens.has(e)

  // 1. Events, ticket types, staff, paid-sales activation, campaigns, publishing.
  const events = []
  let n = 0
  for (const organizer of organizers.filter(canLogin)) {
    const tok = tokens.get(organizer)
    // Paid sales need a verified payout account; organizers without one only get free events.
    const payout = await attempt(() => call(tok, 'GET', '/me/payout-account'))
    const canSell = Boolean(payout?.verified_at)
    for (let i = 0; i < PER_ORGANIZER; i++, n++) {
      const plan = eventPlan(n, organizer)
      if (!canSell && plan.paid) {
        plan.paid = false
        plan.body.refund_policy = ''
      }
      const ev = await call(tok, 'POST', '/organizer/events', plan.body)
      summary.events++
      const soldOutTrap = n === 3
      const types = []
      for (const tt of ticketTypes(plan, soldOutTrap)) types.push(await call(tok, 'POST', `/organizer/events/${ev.id}/ticket-types`, tt))
      for (const s of shuffle(staffPool.filter(canLogin)).slice(0, int(1, 2))) {
        await attempt(() => call(tok, 'POST', `/organizer/events/${ev.id}/staff`, { email: s, can_undo_check_in: chance(0.3) }))
      }
      const record = { ...plan, id: ev.id, key: ev.access_key, types, campaigns: [], orders: [] }
      events.push(record)
      if (plan.phase === 'draft') continue
      if (plan.paid) {
        await call(tok, 'POST', `/organizer/events/${ev.id}/paid-sales/activate`, { outcome: 'approve', accept_terms: true })
        for (let c = 0; c < (chance(0.6) ? int(1, 2) : 0); c++) {
          const percent = chance(0.6)
          const camp = await attempt(() => call(tok, 'POST', `/organizer/events/${ev.id}/campaigns`, {
            name: pick(['Instagram spring', 'Telegram channel', 'University partners', 'Early bird', 'Friends of the venue']),
            discount_type: percent ? 'percent' : 'fixed',
            discount_value: percent ? pick([10, 15, 20, 25, 30]) : pick([500, 1000, 1500, 2000]),
            max_redemptions: chance(0.5) ? int(5, 40) : null,
            ticket_type_ids: [],
          }))
          if (camp) {
            record.campaigns.push(camp)
            summary.campaigns++
          }
        }
      }
      await call(tok, 'POST', `/organizer/events/${ev.id}/publish`)
      summary.published++
    }
  }
  console.log(`events: ${summary.events} (${summary.published} published)`)

  // 2. Orders and simulated payments.
  const live = events.filter((e) => e.phase !== 'draft')
  const jobs = []
  for (const ev of live) {
    const count = ev.types.some((t) => t.quantity <= 12) ? 25 : int(6, 28)
    for (let i = 0; i < count; i++) jobs.push({ ev, buyer: pick(buyers.filter(canLogin)) })
  }
  // The README demo attendee always gets a few orders to look at.
  for (const ev of shuffle(live.filter((e) => e.body.visibility === 'public')).slice(0, 5)) jobs.push({ ev, buyer: 'attendee@biletflow.kz', always: true })
  await pool(shuffle(jobs), 6, async ({ ev, buyer, always }) => {
    if (!canLogin(buyer)) return
    const tok = tokens.get(buyer)
    const tt = pick(ev.types)
    const quantity = Math.min(int(1, 3), tt.max_per_order)
    const camp = ev.campaigns.length && chance(0.35) ? pick(ev.campaigns) : null
    const order = await attempt(() => call(tok, 'POST', `/events/${ev.id}/orders`, {
      items: [{ ticket_type_id: tt.id, quantity }],
      promo_code: camp?.code ?? null,
      key: ev.body.visibility === 'public' ? null : ev.key,
    }))
    if (!order) return
    summary.orders++
    let final = order
    if (order.status === 'pending_payment') {
      const roll = always ? 0 : rand()
      if (roll < 0.84) final = await attempt(() => call(tok, 'POST', `/me/orders/${order.id}/pay`, { outcome: 'approve' }))
      else if (roll < 0.9) {
        await attempt(() => call(tok, 'POST', `/me/orders/${order.id}/pay`, { outcome: 'decline' }))
        summary.declined++
        final = null
      } else {
        if (chance(0.6)) await attempt(() => call(tok, 'POST', `/me/orders/${order.id}/cancel`, { reason: 'Changed my mind' }))
        summary.abandoned++
        final = null
      }
    }
    if (final?.status === 'confirmed') {
      summary.confirmed++
      ev.orders.push({ ...final, buyer })
    }
  })
  console.log(`orders: ${summary.orders} (${summary.confirmed} confirmed)`)

  // 3. Refunds (organizer, paid) and cancellations (attendee, free) on upcoming events.
  for (const ev of live.filter((e) => e.phase === 'upcoming')) {
    const tok = tokens.get(ev.organizer)
    for (const o of ev.orders) {
      if (o.buyer === 'attendee@biletflow.kz' || !chance(0.07)) continue
      if (o.total > 0) {
        if (await attempt(() => call(tok, 'POST', `/organizer/events/${ev.id}/orders/${o.id}/refund`, { reason: pick(['Attendee request', 'Duplicate purchase', 'Cannot attend']) }))) {
          summary.refunds++
          o.status = 'refunded'
        }
      } else if (await attempt(() => call(tokens.get(o.buyer), 'POST', `/me/orders/${o.id}/cancel`, { reason: 'Cannot attend' }))) {
        summary.cancellations++
        o.status = 'cancelled'
      }
    }
  }

  // 4. Check-ins at events that are running (active now, or completed after backdating).
  for (const ev of live.filter((e) => e.phase === 'active' || e.phase === 'completed')) {
    const staffTok = tokens.get(ev.organizer) // the organizer may always check people in
    const rate = ev.phase === 'completed' ? 0.6 + rand() * 0.35 : 0.3 + rand() * 0.3
    for (const o of ev.orders.filter((x) => x.status === 'confirmed')) {
      for (const t of o.tickets) {
        if (!chance(rate)) continue
        if (await attempt(() => call(staffTok, 'POST', `/staff/events/${ev.id}/tickets/${t.id}/check-in`, { gate: pick(['Main entrance', 'Gate B', 'VIP entrance']) }))) summary.checkIns++
      }
    }
  }
  console.log(`refunds: ${summary.refunds}, free cancellations: ${summary.cancellations}, check-ins: ${summary.checkIns}`)

  // 5. Cancelled events (after some sales, so attendees get refunds and notices).
  for (const ev of live.filter((e) => e.phase === 'cancelled')) {
    await attempt(() => call(tokens.get(ev.organizer), 'POST', `/organizer/events/${ev.id}/cancel`, { reason: pick(['Venue unavailable', 'Headliner cancelled the tour', 'Weather warning']) }))
  }

  // 6. Support cases: attendees ask organizers; organizers ask the platform.
  const SUBJECTS = {
    ticket_delivery: ['Ticket email did not arrive', 'Cannot find my QR code'],
    payment: ['Charged but order still pending?', 'Payment declined twice'],
    refund: ['When will I get my refund?', 'Can I get a refund?'],
    event_information: ['Is there parking at the venue?', 'What time do doors open?', 'Is the event child-friendly?'],
    check_in: ['Can I enter with a printed ticket?', 'My friend has my ticket'],
    account: ['Change the name on my ticket'],
    technical: ['PDF does not open on my phone'],
  }
  const REPLIES = ['Thanks for reaching out! Let me check.', 'Yes, that works.', 'We have resent the ticket to your email.', 'Doors open one hour before the start.', 'The refund was issued; it can take 3–5 business days.', 'Please show the QR code from the PDF at the entrance.']
  const withOrders = live.filter((e) => e.orders.length)
  {
    const adminTok = await attempt(() => login('admin@biletflow.kz'))
    for (let i = 0; i < 28 && withOrders.length; i++) {
      const ev = pick(withOrders)
      const o = pick(ev.orders)
      const category = pick(Object.keys(SUBJECTS))
      const c = await attempt(() => call(tokens.get(o.buyer), 'POST', '/support/cases', {
        kind: 'attendee', category, subject: pick(SUBJECTS[category]), message: 'Hello! ' + pick(SUBJECTS[category]) + ' Order ' + o.id.slice(0, 8) + '.',
        event_id: ev.id, order_id: o.id, event_key: ev.key,
      }))
      if (!c) continue
      summary.cases++
      const orgTok = tokens.get(ev.organizer)
      const steps = int(0, 3)
      for (let s = 0; s < steps; s++) {
        const who = s % 2 === 0 ? orgTok : tokens.get(o.buyer)
        if (await attempt(() => call(who, 'POST', `/support/cases/${c.id}/messages`, { body: s % 2 === 0 ? pick(REPLIES) : pick(['Thank you!', 'Still not working, could you check again?', 'Got it, thanks.']) }))) summary.messages++
      }
      const status = steps === 0 ? 'open' : pick(['in_progress', 'waiting_for_customer', 'resolved', 'resolved'])
      if (status !== 'open') await attempt(() => call(orgTok, 'PATCH', `/support/cases/${c.id}`, { status }))
      if (chance(0.1)) await attempt(() => call(tokens.get(o.buyer), 'PATCH', `/support/cases/${c.id}`, { escalated: true }))
    }
    for (const organizer of organizers.filter(canLogin).slice(0, 5)) {
      const category = pick(['activation', 'payment', 'account', 'technical'])
      const c = await attempt(() => call(tokens.get(organizer), 'POST', '/support/cases', {
        kind: 'organizer', category, subject: pick(['When are payouts sent?', 'Activation fee receipt', 'How do I add another Event Admin?', 'CSV export question']), message: 'Hi BiletFlow team, could you help with this?',
      }))
      if (!c) continue
      summary.cases++
      if (adminTok && chance(0.7)) {
        await attempt(() => call(adminTok, 'POST', `/support/cases/${c.id}/messages`, { body: 'Hello! We are looking into it.' }))
        await attempt(() => call(adminTok, 'PATCH', `/support/cases/${c.id}`, { status: pick(['in_progress', 'resolved']) }))
        summary.messages++
      }
    }
  }

  // 7. A few reports for the admin moderation queue.
  for (const ev of shuffle(live.filter((e) => e.body.visibility === 'public' && e.phase === 'upcoming')).slice(0, 5)) {
    const reporter = pick(buyers.filter(canLogin))
    if (await attempt(() => call(tokens.get(reporter), 'POST', `/events/${ev.id}/reports`, { reason: pick(['Looks like a duplicate listing', 'Misleading description', 'Suspicious ticket prices', 'Wrong venue address']) }))) summary.reports++
  }

  // 8. Backdate: spread sales over past weeks and move "completed" events into the past.
  backdate(events.filter((e) => e.phase !== 'draft'))

  console.log('\nDone.', JSON.stringify(summary))
  if (Object.keys(stats.failures).length) console.log('Refused by business rules (expected):', JSON.stringify(stats.failures))
  console.log(`${stats.calls} API calls. Sign in with any demo account, password ${PASSWORD}.`)
}

function backdate(events) {
  const ids = (xs) => (xs.length ? xs.map((e) => `'${e.id}'`).join(',') : `'00000000-0000-0000-0000-000000000000'`)
  const completed = events.filter((e) => e.phase === 'completed')
  const shifts = completed.map((e) => `('${e.id}'::uuid, interval '${e.backdateDays} days')`).join(',\n    ')
  const sql = `
begin;
-- Sales spread: every order of these events happened 3 hours to 24 days earlier.
create temp table seed_spread on commit drop as
  select id as order_id, interval '3 hours' + random() * interval '24 days' as d
  from orders where event_id in (${ids(events)});
update events set created_at = created_at - interval '26 days', updated_at = updated_at - interval '26 days',
  published_at = published_at - interval '25 days' where id in (${ids(events)});
update ticket_types set created_at = created_at - interval '26 days', updated_at = updated_at - interval '26 days' where event_id in (${ids(events)});
update paid_sales_activations set created_at = created_at - interval '25 days', updated_at = updated_at - interval '25 days',
  terms_accepted_at = terms_accepted_at - interval '25 days', activated_at = activated_at - interval '25 days' where event_id in (${ids(events)});
update promo_campaigns set created_at = created_at - interval '25 days', updated_at = updated_at - interval '25 days' where event_id in (${ids(events)});
update staff_assignments set created_at = created_at - interval '25 days' where event_id in (${ids(events)});
update payments p set created_at = p.created_at - interval '25 days' where p.order_id is null and p.event_id in (${ids(events)});
update orders o set created_at = o.created_at - s.d, updated_at = o.updated_at - s.d, paid_at = o.paid_at - s.d,
  expires_at = o.expires_at - s.d, cancelled_at = o.cancelled_at - s.d from seed_spread s where o.id = s.order_id;
update payments p set created_at = p.created_at - s.d from seed_spread s where p.order_id = s.order_id;
update tickets t set issued_at = t.issued_at - s.d from seed_spread s where t.order_id = s.order_id;
update promo_redemptions r set created_at = r.created_at - s.d from seed_spread s where r.order_id = s.order_id;
${completed.length ? `
-- Completed events: move the whole event, with everything that happened at it, into the past.
create temp table seed_shift (event_id uuid, d interval) on commit drop;
insert into seed_shift values
    ${shifts};
update events e set starts_at = starts_at - s.d, ends_at = ends_at - s.d, published_at = published_at - s.d,
  created_at = e.created_at - s.d, updated_at = e.updated_at - s.d from seed_shift s where e.id = s.event_id;
update ticket_types x set created_at = x.created_at - s.d, updated_at = x.updated_at - s.d from seed_shift s where x.event_id = s.event_id;
update paid_sales_activations x set created_at = x.created_at - s.d, updated_at = x.updated_at - s.d, terms_accepted_at = x.terms_accepted_at - s.d, activated_at = x.activated_at - s.d from seed_shift s where x.event_id = s.event_id;
update promo_campaigns x set created_at = x.created_at - s.d, updated_at = x.updated_at - s.d from seed_shift s where x.event_id = s.event_id;
update staff_assignments x set created_at = x.created_at - s.d from seed_shift s where x.event_id = s.event_id;
update orders x set created_at = x.created_at - s.d, updated_at = x.updated_at - s.d, paid_at = x.paid_at - s.d, expires_at = x.expires_at - s.d, cancelled_at = x.cancelled_at - s.d from seed_shift s where x.event_id = s.event_id;
update payments x set created_at = x.created_at - s.d from seed_shift s where x.event_id = s.event_id;
update tickets x set issued_at = x.issued_at - s.d, checked_in_at = x.checked_in_at - s.d, cancelled_at = x.cancelled_at - s.d from seed_shift s where x.event_id = s.event_id;
update check_in_records x set created_at = x.created_at - s.d from seed_shift s where x.event_id = s.event_id;
update refunds x set created_at = x.created_at - s.d from seed_shift s where x.event_id = s.event_id;
update promo_redemptions x set created_at = x.created_at - s.d from seed_shift s, orders o where x.order_id = o.id and o.event_id = s.event_id;
update audit_logs x set created_at = x.created_at - s.d from seed_shift s where x.event_id = s.event_id;
update support_messages m set created_at = m.created_at - s.d from seed_shift s, support_cases c where m.case_id = c.id and c.event_id = s.event_id;
update support_cases x set created_at = x.created_at - s.d, updated_at = x.updated_at - s.d, last_message_at = x.last_message_at - s.d, resolved_at = x.resolved_at - s.d from seed_shift s where x.event_id = s.event_id;
` : ''}
commit;
`
  const out = execFileSync('docker', ['exec', '-i', DB_CONTAINER, 'psql', '-v', 'ON_ERROR_STOP=1', '-U', 'biletflow', '-d', 'biletflow', '-q'], { input: sql, encoding: 'utf8' })
  if (out.trim()) console.log(out.trim())
  console.log(`backdated sales for ${events.length} events; moved ${completed.length} events into the past`)
}

main().catch((e) => {
  console.error(e.message)
  process.exit(1)
})
