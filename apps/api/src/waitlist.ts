// Public unauthenticated route backing navis-website's landing-page signup form
// (separate repo, POST here from https://faufil.org). Plain Hono route rather than
// a tRPC procedure — same rationale as uploads.ts, this isn't an authenticated-app
// concern and has no session to thread through a tRPC context.

import { and, db, eq, isNull, ne, or, sendEmail, waitlistSignups } from '@faufil/db'
import { escapeHtml, generateId } from '@faufil/domain'
import { serverConfig } from '@faufil/domain'
import { Hono } from 'hono'

import { createRateLimiter } from '@faufil/shared'
import { clientIp } from './client-ip'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const NOTIFY_EMAIL = serverConfig().waitlistNotifyEmail

// The landing page's two buttons. Anything else — a stale client, a
// hand-rolled POST — falls back to `waitlist`, the weaker of the two: a garbled
// field should never manufacture a demo request that nobody made, and it must
// never cost the visitor their signup, so this is a fallback and not a 400.
type Intent = 'demo' | 'waitlist'

function readIntent(raw: unknown): Intent {
	return raw === 'demo' ? 'demo' : 'waitlist'
}

// Exported for the unit test — the SMTP send itself is best-effort and untested
// (same as every other notification in this app), but which of the three messages
// goes out is the whole point of this module and is worth pinning down.
export function notification(email: string, locale: string, intent: Intent, promoted: boolean) {
	if (intent === 'waitlist') {
		return {
			subject: 'Nouvelle inscription liste d’attente Faufil',
			html: `<p>${escapeHtml(email)} (${escapeHtml(locale)}) vient de rejoindre la liste d'attente.</p>`,
		}
	}
	return {
		subject: 'Demande de démo Faufil',
		html: promoted
			? `<p>${escapeHtml(email)} (${escapeHtml(locale)}) demande une démo. Cette adresse était déjà sur la liste d'attente.</p>`
			: `<p>${escapeHtml(email)} (${escapeHtml(locale)}) demande une démo.</p>`,
	}
}

// Public + unauthenticated + writes to DB + sends an email on success — the obvious
// abuse case is a script cycling through distinct fake addresses to flood
// WAITLIST_NOTIFY_EMAIL (the per-email unique constraint only stops literal
// duplicates, not that). Per-IP, not per-email: an attacker controls the email, not
// their own source IP. 5/15min comfortably covers a genuine visitor (who submits
// once) while capping the notification-spam blast radius from any single source.
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000
const RATE_LIMIT_MAX = 5
export const rateLimited = createRateLimiter({
	windowMs: RATE_LIMIT_WINDOW_MS,
	max: RATE_LIMIT_MAX,
})

export const waitlist = new Hono()

waitlist.post('/', async (c) => {
	if (!rateLimited(clientIp(c))) {
		return c.json({ error: 'RATE_LIMITED' }, 429)
	}

	const body = await c.req.json().catch(() => null)
	const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
	const locale = typeof body?.locale === 'string' ? body.locale : 'fr'
	const intent = readIntent(body?.intent)

	if (!EMAIL_PATTERN.test(email)) return c.json({ error: 'INVALID_EMAIL' }, 400)

	// Never leak whether an address is already on the list — same "success either
	// way" response on a duplicate. `.returning()` is how we tell a genuine new
	// signup (row comes back) from a re-submitted duplicate (empty array) — only
	// the former is worth a notification.
	const inserted = await db
		.insert(waitlistSignups)
		.values({ id: generateId(), email, locale, intent })
		.onConflictDoNothing({ target: waitlistSignups.email })
		.returning({ id: waitlistSignups.id })

	// A visitor already on the list who comes back and asks for a demo is the whole
	// reason intents get promoted: `onConflictDoNothing` above swallowed that request and no
	// notification went out. Promote the stored intent instead. One-way and guarded
	// on the old value, so it fires at most once per address (a second demo click
	// updates nothing and stays silent) and a later waitlist click can never demote
	// a demo request back down.
	let promoted = false
	if (inserted.length === 0 && intent === 'demo') {
		const upgraded = await db
			.update(waitlistSignups)
			.set({ intent: 'demo' })
			.where(
				and(
					eq(waitlistSignups.email, email),
					// `intent <> 'demo'` alone would be NULL — and so exclude the row — for a
					// signup predating the column, which is exactly the population this has to
					// reach: an early visitor coming back to ask for a demo.
					or(isNull(waitlistSignups.intent), ne(waitlistSignups.intent, 'demo')),
				),
			)
			.returning({ id: waitlistSignups.id })
		promoted = upgraded.length > 0
	}

	// Best-effort: the visitor's signup already succeeded (row is in the DB), an
	// SMTP hiccup on the admin notification shouldn't turn that into an error.
	if ((inserted.length > 0 || promoted) && NOTIFY_EMAIL) {
		sendEmail({
			to: NOTIFY_EMAIL,
			...notification(email, locale, intent, promoted),
		}).catch((error) => {
			console.error('[waitlist] notification email failed', error)
		})
	}

	return c.json({ ok: true })
})
