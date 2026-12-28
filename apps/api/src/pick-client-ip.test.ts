import { describe, expect, it } from 'vitest'

import { pickClientIp } from './pick-client-ip'

// Traefik (infra/k8s) and Caddy (deploy/) both write the address they saw as the last
// X-Forwarded-For entry. Anything before it came from the client or from a proxy further out.
describe('pickClientIp', () => {
	it('reads the last entry behind one proxy', () => {
		expect(pickClientIp('203.0.113.7', '10.42.0.5', 1)).toBe('203.0.113.7')
	})

	it('ignores an address the client wrote in front of the one the proxy added', () => {
		expect(pickClientIp('6.6.6.6, 203.0.113.7', '10.42.0.5', 1)).toBe('203.0.113.7')
	})

	it('reads the entry added by the outermost of two proxies', () => {
		expect(pickClientIp('6.6.6.6, 203.0.113.7, 172.16.0.2', '10.42.0.5', 2)).toBe('203.0.113.7')
	})

	it('takes the first entry when the header is shorter than the proxy count', () => {
		expect(pickClientIp('203.0.113.7', '10.42.0.5', 2)).toBe('203.0.113.7')
	})

	it('uses the socket address with no proxy', () => {
		expect(pickClientIp('6.6.6.6', '203.0.113.7', 0)).toBe('203.0.113.7')
	})

	it('uses the socket address without the header', () => {
		expect(pickClientIp(undefined, '203.0.113.7', 1)).toBe('203.0.113.7')
	})

	it('skips empty entries', () => {
		expect(pickClientIp('203.0.113.7, ', '10.42.0.5', 1)).toBe('203.0.113.7')
	})

	it('falls back to unknown', () => {
		expect(pickClientIp(undefined, undefined, 1)).toBe('unknown')
	})
})
