import { describe, expect, it, vi } from 'vitest'

import {
	deriveUptimeKumaOrigin,
	isUptimeKumaReachable,
	notifyReciprocityFailure,
} from './reciprocity'

describe('deriveUptimeKumaOrigin', () => {
	it('derives the origin from the first configured push URL', () => {
		expect(
			deriveUptimeKumaOrigin([undefined, 'http://10.99.0.2:3001/api/push/disk', 'http://x/y']),
		).toBe('http://10.99.0.2:3001')
	})

	it('returns null when no push URL is configured — nominal for self-hosted', () => {
		expect(deriveUptimeKumaOrigin([undefined, undefined])).toBeNull()
	})

	it('skips a malformed URL rather than throwing', () => {
		expect(deriveUptimeKumaOrigin(['not a url', 'http://10.99.0.2:3001/api/push/disk'])).toBe(
			'http://10.99.0.2:3001',
		)
	})
})

describe('isUptimeKumaReachable', () => {
	it('is reachable on any response, even a non-2xx', async () => {
		const fetchImpl = vi.fn().mockResolvedValue({ ok: false, status: 404 } as Response)
		expect(await isUptimeKumaReachable({ origin: 'http://10.99.0.2:3001', fetchImpl })).toBe(true)
	})

	it('is unreachable on a network failure', async () => {
		const fetchImpl = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'))
		expect(await isUptimeKumaReachable({ origin: 'http://10.99.0.2:3001', fetchImpl })).toBe(false)
	})
})

describe('notifyReciprocityFailure', () => {
	it("sends a plain SMTP email — never the watcher's own ntfy relay", async () => {
		const send = vi.fn().mockResolvedValue(undefined)
		await notifyReciprocityFailure({
			origin: 'http://10.99.0.2:3001',
			operatorEmail: 'hello@faufil.org',
			send,
		})
		expect(send).toHaveBeenCalledTimes(1)
		expect(send.mock.calls[0][0]).toMatchObject({ to: 'hello@faufil.org' })
	})

	it('is a silent no-op when no operator email is configured', async () => {
		const send = vi.fn()
		await notifyReciprocityFailure({
			origin: 'http://10.99.0.2:3001',
			operatorEmail: undefined,
			send,
		})
		expect(send).not.toHaveBeenCalled()
	})

	it('never throws when the send itself fails', async () => {
		const send = vi.fn().mockRejectedValue(new Error('SMTP down'))
		await expect(
			notifyReciprocityFailure({
				origin: 'http://10.99.0.2:3001',
				operatorEmail: 'hello@faufil.org',
				send,
			}),
		).resolves.toBeUndefined()
	})
})
