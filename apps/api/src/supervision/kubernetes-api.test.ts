import { describe, expect, it, vi } from 'vitest'

import { fetchNamespacePods, fetchNodeMemory, parseMemoryQuantity } from './kubernetes-api'

describe('parseMemoryQuantity', () => {
	it('parses binary suffixes (the shape metrics-server/nodes actually return)', () => {
		expect(parseMemoryQuantity('20503Mi')).toBe(20503 * 1024 ** 2)
		expect(parseMemoryQuantity('32865484Ki')).toBe(32865484 * 1024)
		expect(parseMemoryQuantity('4Gi')).toBe(4 * 1024 ** 3)
	})

	it('parses decimal suffixes', () => {
		expect(parseMemoryQuantity('4G')).toBe(4 * 1000 ** 3)
	})

	it('parses a bare byte count', () => {
		expect(parseMemoryQuantity('123456')).toBe(123456)
	})

	it('throws on an unrecognized shape rather than silently returning NaN', () => {
		expect(() => parseMemoryQuantity('197m')).toThrow() // a CPU quantity, not memory
		expect(() => parseMemoryQuantity('not-a-quantity')).toThrow()
	})
})

function jsonResponse(body: unknown, ok = true, status = 200): Response {
	return {
		ok,
		status,
		json: async () => body,
	} as Response
}

describe('fetchNodeMemory', () => {
	it('combines metrics-server usage with the node allocatable as the denominator', async () => {
		const fetchImpl = vi
			.fn()
			.mockResolvedValueOnce(jsonResponse({ items: [{ usage: { memory: '20503Mi' } }] }))
			.mockResolvedValueOnce(
				jsonResponse({ items: [{ status: { allocatable: { memory: '32Gi' } } }] }),
			)

		const result = await fetchNodeMemory({
			baseUrl: 'https://kubernetes.default.svc',
			token: 'tok',
			fetchImpl,
		})

		expect(result.usedBytes).toBe(20503 * 1024 ** 2)
		expect(result.totalBytes).toBe(32 * 1024 ** 3)
		expect(fetchImpl).toHaveBeenCalledTimes(2)
		for (const call of fetchImpl.mock.calls) {
			expect((call[1] as RequestInit).headers).toMatchObject({ Authorization: 'Bearer tok' })
		}
	})

	it('throws when the API reports no node at all', async () => {
		const fetchImpl = vi
			.fn()
			.mockResolvedValueOnce(jsonResponse({ items: [] }))
			.mockResolvedValueOnce(jsonResponse({ items: [] }))

		await expect(
			fetchNodeMemory({ baseUrl: 'https://kubernetes.default.svc', token: 'tok', fetchImpl }),
		).rejects.toThrow()
	})

	it('throws on a non-2xx response rather than swallowing it', async () => {
		const fetchImpl = vi.fn().mockResolvedValueOnce(jsonResponse({}, false, 403))

		await expect(
			fetchNodeMemory({ baseUrl: 'https://kubernetes.default.svc', token: 'tok', fetchImpl }),
		).rejects.toThrow(/403/)
	})
})

describe('fetchNamespacePods', () => {
	it('maps the raw pod shape into the flat snapshot checkPods expects', async () => {
		const fetchImpl = vi.fn().mockResolvedValueOnce(
			jsonResponse({
				items: [
					{
						metadata: { name: 'api-abc' },
						status: {
							phase: 'Running',
							startTime: '2026-08-31T11:58:00.000Z',
							conditions: [{ type: 'Ready', status: 'True' }],
							containerStatuses: [{ state: {} }],
						},
					},
					{
						metadata: { name: 'purge-device-debug-logs-xyz' },
						status: { phase: 'Succeeded' },
					},
					{
						metadata: { name: 'ors-0' },
						status: {
							phase: 'Running',
							conditions: [{ type: 'Ready', status: 'False' }],
							containerStatuses: [{ state: { waiting: { reason: 'CrashLoopBackOff' } } }],
						},
					},
				],
			}),
		)

		const pods = await fetchNamespacePods(
			{ baseUrl: 'https://kubernetes.default.svc', token: 'tok', fetchImpl },
			'navis',
		)

		expect(pods).toEqual([
			{
				name: 'api-abc',
				phase: 'Running',
				startTime: new Date('2026-08-31T11:58:00.000Z'),
				ready: true,
				containerStatuses: [{ waitingReason: null }],
			},
			{
				name: 'purge-device-debug-logs-xyz',
				phase: 'Succeeded',
				startTime: null,
				ready: false,
				containerStatuses: [],
			},
			{
				name: 'ors-0',
				phase: 'Running',
				startTime: null,
				ready: false,
				containerStatuses: [{ waitingReason: 'CrashLoopBackOff' }],
			},
		])
		expect(fetchImpl).toHaveBeenCalledWith(
			'https://kubernetes.default.svc/api/v1/namespaces/navis/pods',
			expect.anything(),
		)
	})
})
