import { describe, expect, it, vi } from 'vitest'

import { fetchNamespaceServiceUsage, parseCpuQuantity } from './kubernetes-services'

function jsonResponse(body: unknown): Response {
	return { ok: true, status: 200, json: async () => body } as Response
}

describe('parseCpuQuantity', () => {
	it('parses nano, micro, milli and whole cores', () => {
		expect(parseCpuQuantity('250000000n')).toBeCloseTo(0.25)
		expect(parseCpuQuantity('500u')).toBeCloseTo(0.0005)
		expect(parseCpuQuantity('44m')).toBeCloseTo(0.044)
		expect(parseCpuQuantity('2')).toBe(2)
	})

	it('throws on an unrecognized shape', () => {
		expect(() => parseCpuQuantity('4Gi')).toThrow()
	})
})

describe('fetchNamespaceServiceUsage', () => {
	it('groups pods by their app label and sums memory, CPU and restarts', async () => {
		const fetchImpl = vi
			.fn()
			.mockResolvedValueOnce(
				jsonResponse({
					items: [
						{
							metadata: { name: 'api-abc', labels: { app: 'api' } },
							status: { containerStatuses: [{ restartCount: 2 }] },
						},
						{
							metadata: { name: 'postgres-0', labels: { app: 'postgres' } },
							status: { containerStatuses: [{ restartCount: 0 }, { restartCount: 1 }] },
						},
						{ metadata: { name: 'job-xyz' }, status: {} },
					],
				}),
			)
			.mockResolvedValueOnce(
				jsonResponse({
					items: [
						{
							metadata: { name: 'api-abc' },
							containers: [{ usage: { memory: '400Mi', cpu: '44m' } }],
						},
						{
							metadata: { name: 'postgres-0' },
							containers: [
								{ usage: { memory: '1Gi', cpu: '100000000n' } },
								{ usage: { memory: '10Mi', cpu: '1m' } },
							],
						},
						{
							metadata: { name: 'job-xyz' },
							containers: [{ usage: { memory: '1Mi', cpu: '1m' } }],
						},
					],
				}),
			)
		const services = await fetchNamespaceServiceUsage(
			{ baseUrl: 'https://kubernetes.default.svc', token: 't', fetchImpl },
			'navis',
		)
		expect(Object.keys(services).sort()).toEqual(['api', 'postgres'])
		expect(services.api).toEqual({ memBytes: 400 * 1024 ** 2, cpuCores: 0.044, restartCount: 2 })
		expect(services.postgres?.memBytes).toBe(1024 ** 3 + 10 * 1024 ** 2)
		expect(services.postgres?.cpuCores).toBeCloseTo(0.101)
		expect(services.postgres?.restartCount).toBe(1)
		const urls = fetchImpl.mock.calls.map((call) => call[0])
		expect(urls).toContain('https://kubernetes.default.svc/api/v1/namespaces/navis/pods')
		expect(urls).toContain(
			'https://kubernetes.default.svc/apis/metrics.k8s.io/v1beta1/namespaces/navis/pods',
		)
	})
})
