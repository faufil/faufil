import { DrizzleQueryError } from '@faufil/db'
import * as Sentry from '@sentry/hono/node'
import type { ErrorEvent } from '@sentry/node'
import { TRPCError } from '@trpc/server'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { scrubEvent, trpcOnError } from './monitoring'

// Une requête SQL échouée ne doit laisser partir aucune de ses valeurs. Sentry
// tourne ici avec un transport neutre et le même `beforeSend` que la prod ; on lit ce
// qui partirait sur le fil. Fichier isolé par vitest (un worker par fichier).
//
// Les valeurs-témoins sont assemblées à l'exécution : l'intégration ContextLines joint
// les lignes-source des frames, un littéral voisin d'un appel ferait un faux positif.
const EMAIL = ['marie', '@', 'example.org'].join('')
const LAT = ['48', '8566'].join('.')
const SECOND_LINE = ['ligne-deux', 'confidentielle'].join('-')
const UUID_VALUE = ['pas', 'un', 'uuid', 'secret'].join('-')

const QUERY = 'insert into "users" ("email", "lat") values ($1, $2)'

const captured: ErrorEvent[] = []

beforeAll(() => {
	Sentry.init({
		dsn: 'https://key@example.ingest.de.sentry.io/1',
		tracesSampleRate: 0,
		sendDefaultPii: false,
		transport: () => ({
			send: () => Promise.resolve({}),
			flush: () => Promise.resolve(true),
		}),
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

beforeEach(() => {
	captured.length = 0
})

async function lastEvent(): Promise<ErrorEvent> {
	await Sentry.flush(2000)
	const event = captured.at(-1)
	if (!event) throw new Error('no event captured')
	return event
}

function failedQuery(params: unknown[], cause?: Error): TRPCError {
	const queryError = new DrizzleQueryError(QUERY, params, cause)
	return new TRPCError({ code: 'INTERNAL_SERVER_ERROR', cause: queryError })
}

describe('SQL values in error events', () => {
	it('keeps the query but none of its values for a DrizzleQueryError through trpcOnError', async () => {
		trpcOnError({ error: failedQuery([EMAIL, Number(LAT)]) })
		const event = await lastEvent()
		const serialized = JSON.stringify(event)

		expect(serialized).not.toContain(EMAIL)
		expect(serialized).not.toContain(LAT)
		expect(event.exception?.values?.some((v) => v.value?.includes(QUERY))).toBe(true)
	})

	it('drops everything after params:, even across a line break in a parameter', async () => {
		trpcOnError({ error: failedQuery([`${EMAIL}\n${SECOND_LINE}`, 1]) })
		const serialized = JSON.stringify(await lastEvent())

		expect(serialized).not.toContain(EMAIL)
		expect(serialized).not.toContain(SECOND_LINE)
	})

	it('keeps a Postgres cause message without the value it quotes', async () => {
		const pgError = new Error(`invalid input syntax for type uuid: "${UUID_VALUE}"`)
		trpcOnError({ error: failedQuery([UUID_VALUE], pgError) })
		const event = await lastEvent()

		expect(JSON.stringify(event)).not.toContain(UUID_VALUE)
		expect(
			event.exception?.values?.some((v) => v.value?.includes('invalid input syntax for type uuid')),
		).toBe(true)
	})

	it('sends no console argument attached as a breadcrumb to a later error', async () => {
		const queryError = new DrizzleQueryError(QUERY, [EMAIL, Number(LAT)])
		console.error('tRPC INTERNAL_SERVER_ERROR', { message: queryError.message, cause: queryError })
		Sentry.captureException(new Error('a later, unrelated failure'))
		const event = await lastEvent()
		const serialized = JSON.stringify(event)

		const crumb = event.breadcrumbs?.find((b) => b.category === 'console')
		expect(crumb?.message).toBe('tRPC INTERNAL_SERVER_ERROR')
		expect(crumb?.data?.arguments).toBeUndefined()
		expect(serialized).not.toContain(EMAIL)
		expect(serialized).not.toContain(LAT)
	})

	it('scrubs a console message whose first argument is the failed query itself', () => {
		const message = new DrizzleQueryError(QUERY, [EMAIL]).message
		const event = scrubEvent({
			type: undefined,
			message,
			breadcrumbs: [
				{ category: 'console', message, data: { arguments: [message], logger: 'console' } },
			],
		} as ErrorEvent)

		expect(JSON.stringify(event)).not.toContain(EMAIL)
		expect(event.message).toContain(QUERY)
		expect(event.breadcrumbs?.[0]?.message).toContain(QUERY)
		expect(event.breadcrumbs?.[0]?.data).toEqual({ logger: 'console' })
	})
})
