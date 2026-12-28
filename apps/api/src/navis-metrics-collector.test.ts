import { Hono } from 'hono'
import { describe, expect, it } from 'vitest'

import {
	countTrpcServerError,
	isTrpcServerFault,
	requestMetrics,
	requestWindow,
	startInProcessCollector,
} from './navis-metrics-collector'

describe('request metrics middleware', () => {
	it('counts requests and 5xx of Hono routes, and leaves /trpc 5xx to the router', async () => {
		const collector = startInProcessCollector()
		collector.drain()
		const app = new Hono()
		app.use('*', requestMetrics())
		app.get('/ok', (c) => c.text('ok'))
		app.get('/boom', (c) => c.text('boom', 500))
		app.get('/trpc/x', (c) => c.text('boom', 500))

		await app.request('/ok')
		await app.request('/boom')
		await app.request('/trpc/x')
		countTrpcServerError()

		const reading = collector.drain()
		collector.stop()
		expect(reading.requests).toBe(3)
		// /boom once, the tRPC failure once (through onError), /trpc/x's own status not twice.
		expect(reading.errors5xx).toBe(2)
		expect(reading.latencyP95Ms).not.toBeNull()
		expect(reading.processRssBytes).toBeGreaterThan(0)
	})

	it('starts every minute from zero', () => {
		requestWindow.drain()
		expect(requestWindow.drain().requests).toBe(0)
	})

	it('treats only the codes that map to a 5xx as server faults', () => {
		expect(isTrpcServerFault('INTERNAL_SERVER_ERROR')).toBe(true)
		expect(isTrpcServerFault('SERVICE_UNAVAILABLE')).toBe(true)
		expect(isTrpcServerFault('BAD_REQUEST')).toBe(false)
		expect(isTrpcServerFault('UNAUTHORIZED')).toBe(false)
	})
})
