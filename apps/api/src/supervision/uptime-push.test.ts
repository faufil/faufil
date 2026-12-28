import { describe, expect, it, vi } from 'vitest'

import { pingHeartbeat } from './uptime-push'

describe('pingHeartbeat', () => {
	it('does nothing (and never throws) when no URL is configured — nominal for self-hosted', async () => {
		const fetchImpl = vi.fn()
		await expect(
			pingHeartbeat({
				name: 'navis-realtime',
				url: undefined,
				status: 'ok',
				message: 'fresh',
				fetchImpl,
			}),
		).resolves.toBeUndefined()
		expect(fetchImpl).not.toHaveBeenCalled()
	})

	it('pings on ok, carrying status=up and the message', async () => {
		const fetchImpl = vi.fn().mockResolvedValue({ ok: true } as Response)
		await pingHeartbeat({
			name: 'navis-realtime',
			url: 'http://10.99.0.2:3001/api/push/abc',
			status: 'ok',
			message: 'last position received 3s ago',
			fetchImpl,
		})
		expect(fetchImpl).toHaveBeenCalledTimes(1)
		const calledUrl = new URL(fetchImpl.mock.calls[0][0] as string)
		expect(calledUrl.origin + calledUrl.pathname).toBe('http://10.99.0.2:3001/api/push/abc')
		expect(calledUrl.searchParams.get('status')).toBe('up')
		expect(calledUrl.searchParams.get('msg')).toBe('last position received 3s ago')
	})

	it("still pings on warn — a warning must not break the dead man's switch", async () => {
		const fetchImpl = vi.fn().mockResolvedValue({ ok: true } as Response)
		await pingHeartbeat({
			name: 'navis-disk',
			url: 'http://10.99.0.2:3001/api/push/disk',
			status: 'warn',
			message: 'disk: 91.0% used (>= 90%)',
			fetchImpl,
		})
		expect(fetchImpl).toHaveBeenCalledTimes(1)
	})

	it("withholds the ping on alert — the whole dead man's switch mechanism", async () => {
		const fetchImpl = vi.fn()
		await pingHeartbeat({
			name: 'navis-disk',
			url: 'http://10.99.0.2:3001/api/push/disk',
			status: 'alert',
			message: 'disk: 96.0% used (>= 95%)',
			fetchImpl,
		})
		expect(fetchImpl).not.toHaveBeenCalled()
	})

	// /amendment §f — the ntfy.sh relay is a public topic guessable by name,
	// so nothing beyond "a neutral monitor name and an HTTP code" may transit through
	// it. checkPods (heartbeat-checks.ts) can name a specific pod/service in its
	// message, but only ever at `alert` status — this pins that an alert-status message
	// (whatever it names) never reaches the network call, regardless of how identifying
	// its content is.
	it('never sends an alert-status message over the network, even one naming a specific pod', async () => {
		const fetchImpl = vi.fn()
		await pingHeartbeat({
			name: 'navis-pods',
			url: 'http://10.99.0.2:3001/api/push/pods',
			status: 'alert',
			message: 'photon-0: CrashLoopBackOff; ors-0: Failed',
			fetchImpl,
		})
		expect(fetchImpl).not.toHaveBeenCalled()
	})

	it('never throws when the push itself fails (best-effort)', async () => {
		const fetchImpl = vi.fn().mockRejectedValue(new Error('network down'))
		await expect(
			pingHeartbeat({
				name: 'navis-realtime',
				url: 'http://10.99.0.2:3001/api/push/abc',
				status: 'ok',
				message: 'fresh',
				fetchImpl,
			}),
		).resolves.toBeUndefined()
	})

	it('never throws when the push responds non-2xx', async () => {
		const fetchImpl = vi.fn().mockResolvedValue({ ok: false, status: 500 } as Response)
		await expect(
			pingHeartbeat({
				name: 'navis-realtime',
				url: 'http://10.99.0.2:3001/api/push/abc',
				status: 'ok',
				message: 'fresh',
				fetchImpl,
			}),
		).resolves.toBeUndefined()
	})
})
