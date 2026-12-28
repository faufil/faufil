import * as Sentry from '@sentry/hono/node'
import type { ErrorEvent } from '@sentry/node'
import { Hono } from 'hono'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { installHonoMonitoring, scrubEvent } from './monitoring'

// Remontée et purge, vérifiées de bout en bout EN PROCESS (au plus près d'un « cas réel »
// sans joindre le vrai service Sentry) : on initialise Sentry avec un transport neutre
// (rien ne part sur le réseau) et le même `beforeSend`/scrubbing que la prod, on câble le
// middleware Hono exactement comme index.ts, puis on fait échouer une route en portant un
// cookie de session. On affirme (1) qu'une erreur serveur non gérée EST capturée, et (2)
// qu'aucune donnée nominative ne subsiste dans l'événement produit.
//
// Ce fichier est isolé par vitest (un worker par fichier), donc l'init global de Sentry
// ici n'affecte pas monitoring.test.ts (qui, lui, vérifie le no-op sans DSN).

const captured: ErrorEvent[] = []

beforeAll(() => {
	Sentry.init({
		dsn: 'https://key@example.ingest.de.sentry.io/1',
		tracesSampleRate: 0,
		sendDefaultPii: false,
		// Transport neutre : le SDK « envoie » dans le vide, aucun appel réseau.
		transport: () => ({
			send: () => Promise.resolve({}),
			flush: () => Promise.resolve(true),
		}),
		// Même point de scrubbing que la prod ; on capte au passage le résultat scrubbé
		// (ce qui partirait réellement sur le fil) pour l'inspecter.
		beforeSend: (event) => {
			const scrubbed = scrubEvent(event)
			captured.push(scrubbed)
			return scrubbed
		},
	})
})

afterAll(async () => {
	await Sentry.close()
})

// Construit la valeur du cookie de session À L'EXÉCUTION plutôt qu'en littéral : sinon
// l'intégration ContextLines de Sentry, qui joint les lignes-source du frame de test
// (l'appel `app.request` est adjacent au `throw`), ferait apparaître la chaîne dans
// l'événement — un faux positif de code-source, pas une vraie fuite de donnée de requête.
// Assemblée ainsi, la chaîne contiguë n'existe qu'au runtime, jamais dans le source.
const SESSION_VALUE = ['s3cr', 'et-ses', 'sion-tok', 'en-xyz'].join('')

describe('Hono error capture (end-to-end)', () => {
	it('captures an unhandled route error, scrubbed of the session cookie', async () => {
		captured.length = 0
		const app = new Hono()
		installHonoMonitoring(app)
		app.get('/boom', () => {
			throw new Error('kaboom — unhandled server fault')
		})

		const res = await app.request('http://localhost/boom?lat=48.8566', {
			headers: { cookie: `better-auth.session_token=${SESSION_VALUE}` },
		})
		expect(res.status).toBe(500)

		await Sentry.flush(2000)

		// L'erreur serveur non gérée est bien remontée.
		expect(captured.length).toBeGreaterThan(0)
		const event = captured[captured.length - 1]
		expect(event?.exception?.values?.[0]?.value).toContain('kaboom')

		// La donnée de requête réellement attachée par le middleware
		// (`normalizedRequest`) est purgée : la valeur runtime du cookie de session
		// n'apparaît NULLE PART dans l'événement transmis, et la requête est réduite à
		// méthode + chemin, sans en-têtes ni chaîne de requête.
		expect(JSON.stringify(event)).not.toContain(SESSION_VALUE)
		expect(event?.request?.url).toBe('http://localhost/boom')
		expect(event?.request?.headers).toBeUndefined()
		expect(event?.request?.query_string).toBeUndefined()
	})
})
