import { afterEach, describe, expect, it, vi } from 'vitest'

import { OrsMatrixProvider } from './routing-matrix'

const locations = [
	{ key: 'a', lat: 48.11, lon: 2.21 },
	{ key: 'b', lat: 48.12, lon: 2.22 },
	{ key: 'c', lat: 48.13, lon: 2.23 },
]

function logLine(): string {
	const log = vi.mocked(console.error)
	expect(log).toHaveBeenCalledTimes(1)
	return String(log.mock.calls[0]?.[0])
}

describe('a failed ORS matrix leaves a log line', () => {
	afterEach(() => {
		vi.restoreAllMocks()
	})

	it('carries the profile, size, HTTP status, ORS code and message, without coordinates', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {})
		const provider = new OrsMatrixProvider('http://ors.local', async () =>
			Response.json(
				{ error: { code: 6020, message: 'Unable to find a route near 2.123456 48.654321.' } },
				{ status: 500 },
			),
		)
		expect(await provider.matrix({ profile: 'vehicle', locations, avoidPolygons: [] })).toEqual({
			status: 'unavailable',
		})
		const line = logLine()
		for (const part of ['driving-car', '3 points', 'HTTP 500', 'code 6020', 'Unable to find']) {
			expect(line).toContain(part)
		}
		expect(line).not.toMatch(/\d[.,]\d/)
	})

	it('says so when ORS cannot be reached', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {})
		const provider = new OrsMatrixProvider('http://ors.local', async () => {
			throw new TypeError('fetch failed')
		})
		expect(await provider.matrix({ profile: 'pedestrian', locations, avoidPolygons: [] })).toEqual({
			status: 'unavailable',
		})
		const line = logLine()
		expect(line).toContain('foot-walking')
		expect(line).toContain('unreachable (fetch failed)')
	})

	it('keeps the HTTP status when the body is not ORS JSON', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {})
		const provider = new OrsMatrixProvider('http://ors.local', async () =>
			Response.json({ error: null }, { status: 502 }),
		)
		await provider.matrix({ profile: 'vehicle', locations, avoidPolygons: [] })
		expect(logLine()).toMatch(/HTTP 502$/)
	})
})
