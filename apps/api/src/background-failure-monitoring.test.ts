import * as Sentry from '@sentry/hono/node'
import type { ErrorEvent } from '@sentry/node'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { captureBackgroundFailure } from './background-failure-monitoring'
import { scrubEvent } from './monitoring'

// A background failure reaches the transport with its label as a tag and its
// internal ids as context, through the same `beforeSend` as production. The transport
// sends nothing over the network.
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

describe('captureBackgroundFailure', () => {
	it('sends the error, tagged with its label, with its internal ids as context', async () => {
		captureBackgroundFailure({
			label: 'solo-outing.evaluate',
			ids: { soloOutingId: 'out-1' },
			error: new Error('evaluation down'),
		})
		await Sentry.flush(2000)

		const event = captured[captured.length - 1]
		expect(event?.exception?.values?.[0]?.value).toBe('evaluation down')
		expect(event?.tags?.background_task).toBe('solo-outing.evaluate')
		expect(event?.contexts?.background_task).toEqual({
			label: 'solo-outing.evaluate',
			soloOutingId: 'out-1',
		})
	})
})
