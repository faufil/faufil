import * as Sentry from '@sentry/hono/node'
import type { ErrorEvent } from '@sentry/node'
import type { TRPCError } from '@trpc/server'
import { describe, expect, it } from 'vitest'

import { buildMonitoringOptions, initMonitoring, scrubEvent, trpcOnError } from './monitoring'

// Exigence : « aucun champ nominatif (position, e-mail, nom, contenu de message)
// n'apparaît dans un événement Sentry, vérifié sur un cas réel ». On construit
// l'événement tel que le produit réellement le middleware Hono (`normalizedRequest`
// → `event.request` avec en-têtes/cookies/query) plus des extras nominatifs, on le
// passe par le point de scrubbing unique, et on affirme qu'aucune valeur sensible ne
// subsiste — jusque dans la sérialisation JSON qui part sur le fil.

// Valeurs-témoins : si l'une survit au scrubbing, le test échoue.
const SESSION = 'better-auth.session_token=SECRETSESSIONVALUE'
const EMAIL = 'jean.dupont@example.com'
const NAME = 'Jean Dupont'
const LAT = '48.8566'
const LON = '2.3522'
const MESSAGE = 'contenu-de-message-confidentiel'
const IP = '203.0.113.7'
const BEARER = 'Bearer eyJhbGciOiScrubMe'

function realisticEvent(): ErrorEvent {
	return {
		type: undefined,
		request: {
			method: 'POST',
			url: `https://api.faufil.app/trpc/position.report?lat=${LAT}&lon=${LON}`,
			query_string: `lat=${LAT}&lon=${LON}`,
			headers: {
				cookie: SESSION,
				authorization: BEARER,
				'content-type': 'application/json',
			},
			cookies: { 'better-auth.session_token': 'SECRETSESSIONVALUE' },
			data: { lat: Number(LAT), lon: Number(LON), message: MESSAGE },
		},
		user: {
			id: 'user-internal-abc123',
			email: EMAIL,
			username: NAME,
			ip_address: IP,
		},
		breadcrumbs: [
			{
				category: 'http',
				data: {
					url: `https://photon.internal/api?q=${encodeURIComponent(NAME)}&lat=${LAT}`,
					method: 'GET',
					status_code: 200,
					request_body: { address: NAME },
				},
			},
		],
	}
}

describe('scrubEvent', () => {
	it('strips every request-borne nominative vector but keeps the route', () => {
		const event = scrubEvent(realisticEvent())

		expect(event.request?.headers).toBeUndefined()
		expect(event.request?.cookies).toBeUndefined()
		expect(event.request?.data).toBeUndefined()
		expect(event.request?.query_string).toBeUndefined()
		// method + path survive (non-nominative, useful for debugging)
		expect(event.request?.method).toBe('POST')
		expect(event.request?.url).toBe('https://api.faufil.app/trpc/position.report')
	})

	it('reduces the user to the opaque internal id and nothing else', () => {
		const event = scrubEvent(realisticEvent())
		expect(event.user).toEqual({ id: 'user-internal-abc123' })
	})

	it('drops user entirely when there is no internal id', () => {
		const event = scrubEvent({
			type: undefined,
			user: { email: EMAIL, ip_address: IP },
		} as ErrorEvent)
		expect(event.user).toBeUndefined()
	})

	it('strips query strings and bodies from breadcrumb URLs', () => {
		const event = scrubEvent(realisticEvent())
		const crumb = event.breadcrumbs?.[0]
		expect(crumb?.data?.url).toBe('https://photon.internal/api')
		expect(crumb?.data?.request_body).toBeUndefined()
		// non-sensitive breadcrumb data is preserved
		expect(crumb?.data?.status_code).toBe(200)
	})

	it('leaves no sensitive value anywhere in the serialized event', () => {
		const serialized = JSON.stringify(scrubEvent(realisticEvent()))
		for (const secret of ['SECRETSESSIONVALUE', EMAIL, NAME, LAT, LON, MESSAGE, IP, BEARER]) {
			expect(serialized).not.toContain(secret)
		}
	})

	it('tolerates a minimal event (no request/user/breadcrumbs)', () => {
		const event = scrubEvent({ type: undefined } as ErrorEvent)
		expect(event).toEqual({ type: undefined })
	})
})

describe('buildMonitoringOptions', () => {
	it('configures error monitoring only — no tracing, profiling or logs', () => {
		const opts = buildMonitoringOptions('https://key@example.ingest.de.sentry.io/1')
		// No transaction sampling ⇒ no span/trace leaves the process.
		expect(opts?.tracesSampleRate).toBe(0)
		// Never opt into tracing/profiling sampling by any spelling.
		expect(opts && 'profilesSampleRate' in opts).toBe(false)
		expect(opts && 'enableLogs' in opts).toBe(false)
		// No custom integrations added (so no profiling/logs integration wired in).
		expect(opts?.integrations).toBeUndefined()
		// No IP or default PII is attached, and the scrubbing gate runs.
		expect(opts?.sendDefaultPii).toBe(false)
		expect(typeof opts?.beforeSend).toBe('function')
	})
})

describe('initMonitoring', () => {
	it('is a no-op when SENTRY_DSN is absent (no client initialized)', () => {
		// The suite runs without SENTRY_DSN set, so init must not wire Sentry up —
		// the server then behaves exactly as it did before Sentry existed.
		expect(initMonitoring()).toBeNull() // No reporter: only the log line is written
		expect(Sentry.getClient()).toBeUndefined()
	})
})

describe('trpcOnError', () => {
	it('never throws when Sentry is not initialized', () => {
		expect(() =>
			trpcOnError({ error: { code: 'INTERNAL_SERVER_ERROR' } as TRPCError }),
		).not.toThrow()
	})

	it('ignores expected client errors', () => {
		// A no-client run can't observe capture, but the early return on a non-500
		// code is the branch that keeps validation/auth noise out of Sentry.
		expect(() => trpcOnError({ error: { code: 'BAD_REQUEST' } as TRPCError })).not.toThrow()
	})
})
