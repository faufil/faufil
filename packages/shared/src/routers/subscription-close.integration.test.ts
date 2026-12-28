// A client that leaves the live channel ends its subscription without an error,
// and leaves no listener on the bus. Covers the three bus-backed subscriptions.
import { pool } from '@faufil/db'
import { fetchRequestHandler } from '@trpc/server/adapters/fetch'
import { afterAll, describe, expect, it, vi } from 'vitest'

import { openRealtimeConnections } from '../navis-metrics'
import type { RealtimeBusEvent } from '../realtime-events'
import { realtimeEventBus } from '../realtime-events'
import { appRouter } from '../router'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'
import type { Context } from '../trpc-context'

afterAll(async () => {
	await pool.end()
})

type Path = 'realtime.subscribe' | 'realtime.subscribeField' | 'logEntry.subscribe'
const PATHS: Path[] = ['realtime.subscribe', 'realtime.subscribeField', 'logEntry.subscribe']

function busListeners(): number {
	return realtimeEventBus.emitter.listenerCount('event')
}

function emit(event: Record<string, unknown> & { type: string; operationId: string }): void {
	realtimeEventBus.emit('event', event as unknown as RealtimeBusEvent)
}

function emitHarmless(operationId: string): void {
	emit({ type: 'poi.deleted', id: crypto.randomUUID(), operationId })
}

async function memberOfNewOperation(): Promise<{ ctx: Context; operationId: string }> {
	const { ctx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const { operation } = await createOperationWithAssetAs(ctx, org.id)
	return { ctx, operationId: operation.id }
}

function subscribeWith(ctx: Context, path: Path, operationId: string, signal?: AbortSignal) {
	const caller = createCaller(ctx, { signal })
	const input = { operationId }
	if (path === 'realtime.subscribe') return caller.realtime.subscribe(input)
	if (path === 'realtime.subscribeField') return caller.realtime.subscribeField(input)
	return caller.logEntry.subscribe(input)
}

// Through the real HTTP handler, so `onError` (GlitchTip, `countTrpcServerError`) is the
// one the API passes.
async function openOverHttp(ctx: Context, path: Path, operationId: string) {
	const onError = vi.fn()
	const controller = new AbortController()
	const input = encodeURIComponent(JSON.stringify({ operationId }))
	const response = await fetchRequestHandler({
		endpoint: '/trpc',
		req: new Request(`http://localhost/trpc/${path}?input=${input}`, {
			signal: controller.signal,
		}),
		router: appRouter,
		createContext: () => ctx,
		onError,
	})
	const body = response.body
	if (!body) throw new Error('no SSE body')
	const reader = body.getReader()
	await reader.read() // the stream is open, the generator has started
	return { onError, controller, reader }
}

describe.each(PATHS)('%s, a client that leaves', (path) => {
	it('ends without an error and closes its bus listener at the next event', async () => {
		const { ctx, operationId } = await memberOfNewOperation()
		const connections = openRealtimeConnections()
		const listeners = busListeners()
		const controller = new AbortController()

		const subscription = await subscribeWith(ctx, path, operationId, controller.signal)
		const next = subscription[Symbol.asyncIterator]().next()
		await waitFor(async () => busListeners() > listeners)
		expect(openRealtimeConnections()).toBe(connections + 1)

		controller.abort()
		emitHarmless(operationId)
		emitHarmless(operationId)

		await expect(next).resolves.toMatchObject({ done: true })
		expect(openRealtimeConnections()).toBe(connections)
		await waitFor(async () => busListeners() === listeners)
	})

	it('does not reach onError over HTTP', async () => {
		const { ctx, operationId } = await memberOfNewOperation()
		const connections = openRealtimeConnections()
		const listeners = busListeners()

		const { onError, controller, reader } = await openOverHttp(ctx, path, operationId)
		controller.abort()
		emitHarmless(operationId)
		emitHarmless(operationId)

		await waitFor(async () => openRealtimeConnections() === connections)
		await waitFor(async () => busListeners() === listeners)
		await reader.cancel().catch(() => {})
		expect(onError).not.toHaveBeenCalled()
	})
})

describe.each(['realtime.subscribe', 'realtime.subscribeField'] as const)(
	'%s, a refused non-member',
	(path) => {
		it('leaves no listener on the bus', async () => {
			const { operationId } = await memberOfNewOperation()
			const { ctx: outsider } = await signUpAndAuthenticate()
			const connections = openRealtimeConnections()
			const listeners = busListeners()

			const subscription = await subscribeWith(outsider, path, operationId)
			await expect(subscription[Symbol.asyncIterator]().next()).rejects.toMatchObject({
				code: 'FORBIDDEN',
			})

			expect(openRealtimeConnections()).toBe(connections)
			emitHarmless(operationId)
			await waitFor(async () => busListeners() === listeners)
		})
	},
)

// An event each subscription has to look up in the database, with an id Postgres rejects.
const FAILING_EVENT: Record<Path, (operationId: string) => Parameters<typeof emit>[0]> = {
	'realtime.subscribe': (operationId) => ({
		type: 'message.read',
		operationId,
		targetType: 'team',
		targetOrganizationId: null,
		targetTeamId: 'not-a-uuid',
	}),
	'realtime.subscribeField': (operationId) => ({
		type: 'message.created',
		operationId,
		id: 'not-a-uuid',
	}),
	'logEntry.subscribe': (operationId) => ({
		type: 'logEntry.created',
		operationId,
		id: 'not-a-uuid',
	}),
}

describe.each(PATHS)('%s, a real failure', (path) => {
	it('still reaches onError over HTTP', async () => {
		const { ctx, operationId } = await memberOfNewOperation()
		const { onError, reader } = await openOverHttp(ctx, path, operationId)

		emit(FAILING_EVENT[path](operationId))

		await waitFor(async () => onError.mock.calls.length > 0)
		expect(onError.mock.calls[0]?.[0]).toMatchObject({
			error: { code: 'INTERNAL_SERVER_ERROR' },
		})
		await reader.cancel().catch(() => {})
	})
})
