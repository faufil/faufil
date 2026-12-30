// device-address.ts persists through AsyncStorage, mocked as in push-notifications.test.ts.
jest.mock('@react-native-async-storage/async-storage', () => {
	const store: Record<string, string> = {}
	return {
		__esModule: true,
		default: {
			getItem: jest.fn((key: string) => Promise.resolve(store[key] ?? null)),
			setItem: jest.fn((key: string, value: string) => {
				store[key] = value
				return Promise.resolve()
			}),
			removeItem: jest.fn((key: string) => {
				delete store[key]
				return Promise.resolve()
			}),
		},
	}
})

import type { DeviceChannel } from '@faufil/domain'
import { createApnsProvider } from './apns'
import type { ApnsRegistrar } from './apns-native'
import { clearPushRegistration } from './device-address'
import { getPushDiagnosticsState, resetPushDiagnosticsStateForTests } from './push-diagnostics'
import { resetPushMessageDedupForTests } from './push-message'
import { startPush } from './push-notifications'
import { fakeStartPushDeps } from './push-notifications.test-helpers'
import type { PushProvider, PushProviderHandlers } from './push-provider'
import { type RetryTimers, createRetrySchedule, retryDelayMs } from './push-retry'

const flush = () => new Promise((resolve) => setImmediate(resolve))

// A simulated clock: timers run only when the test advances time.
function fakeClock() {
	let now = 0
	let nextId = 1
	const pending = new Map<number, { at: number; callback: () => void }>()
	const timers: RetryTimers = {
		setTimeout: (callback, ms) => {
			const id = nextId++
			pending.set(id, { at: now + ms, callback })
			return id
		},
		clearTimeout: (handle) => {
			pending.delete(handle as number)
		},
		now: () => now,
	}
	return {
		timers,
		get pendingCount() {
			return pending.size
		},
		async advance(ms: number) {
			const target = now + ms
			for (;;) {
				const due = [...pending.entries()]
					.filter(([, timer]) => timer.at <= target)
					.sort((a, b) => a[1].at - b[1].at)[0]
				if (!due) break
				pending.delete(due[0])
				now = due[1].at
				due[1].callback()
				await flush()
			}
			now = target
			await flush()
		},
	}
}

// A provider that answers each `start()` with the next scripted result: an Error is a refused
// token, `'unavailable'` a device without the transport, a string the address.
function scriptedProvider(channel: DeviceChannel, results: Array<string | Error>) {
	let handlers: PushProviderHandlers | undefined
	let starts = 0
	let stops = 0
	const provider: PushProvider = {
		channel,
		isAvailable: () => true,
		start(h) {
			starts += 1
			handlers = h
			const next = results.shift()
			queueMicrotask(() => {
				if (next instanceof Error) h.onError(next)
				else if (next === 'unavailable') h.onUnavailable()
				else if (next) h.onAddress(next)
			})
		},
		stop() {
			stops += 1
		},
	}
	return {
		provider,
		get starts() {
			return starts
		},
		get stops() {
			return stops
		},
		emitMessage: (raw: string) => handlers?.onMessage(raw),
	}
}

// `device.pushChannels` answering each call with the next result (an Error rejects).
function channelsAnswering(...results: Array<DeviceChannel[] | Error>) {
	const calls = { count: 0 }
	const fetch = async () => {
		calls.count += 1
		const next = results.length > 1 ? results.shift() : results[0]
		if (next instanceof Error) throw next
		return next ?? []
	}
	return { fetch, calls }
}

const unavailableServer = () => new Error('HTTP 503')

beforeEach(async () => {
	resetPushDiagnosticsStateForTests()
	resetPushMessageDedupForTests()
	await clearPushRegistration()
})

describe('retryDelayMs', () => {
	it('waits 30 s, 1, 2, 5, then 15 min, and 15 min after that', () => {
		expect([1, 2, 3, 4, 5, 6, 20].map(retryDelayMs)).toEqual([
			30_000, 60_000, 120_000, 300_000, 900_000, 900_000, 900_000,
		])
	})
})

describe('createRetrySchedule', () => {
	it('ignores a nudge sooner than 30 s after the previous attempt, or with nothing to retry', async () => {
		const clock = fakeClock()
		const run = jest.fn()
		const schedule = createRetrySchedule(run, clock.timers)
		schedule.runNow()
		schedule.nudge()
		expect(run).toHaveBeenCalledTimes(1)

		schedule.failed()
		await clock.advance(10_000)
		schedule.nudge()
		expect(run).toHaveBeenCalledTimes(1)

		await clock.advance(20_000)
		expect(run).toHaveBeenCalledTimes(2)
	})
})

describe('startPush retries', () => {
	it('registers once the server comes back after a 503, without a relaunch', async () => {
		const clock = fakeClock()
		const fcm = scriptedProvider('fcm', ['fcm-token'])
		const channels = channelsAnswering(unavailableServer(), ['fcm'])
		const { deps, registered } = fakeStartPushDeps({
			providers: [fcm.provider],
			fetchAnnouncedChannels: channels.fetch,
			timers: clock.timers,
		})
		startPush(deps)
		await flush()

		expect(getPushDiagnosticsState()).toEqual({
			status: 'retrying',
			channel: null,
			message: 'HTTP 503',
		})
		expect(fcm.starts).toBe(0)

		await clock.advance(30_000)
		expect(channels.calls.count).toBe(2)
		expect(registered).toEqual([{ channel: 'fcm', address: 'fcm-token' }])
		expect(getPushDiagnosticsState()).toMatchObject({ status: 'registered', channel: 'fcm' })
	})

	it('retries at once when the network comes back, 30 s at least after the last attempt', async () => {
		const clock = fakeClock()
		let retryNow = () => {}
		const fcm = scriptedProvider('fcm', ['fcm-token'])
		const offline = new Error('Network request failed')
		const channels = channelsAnswering(offline, offline, ['fcm'])
		const { deps, registered } = fakeStartPushDeps({
			providers: [fcm.provider],
			fetchAnnouncedChannels: channels.fetch,
			timers: clock.timers,
			subscribeToRetryTriggers: (trigger) => {
				retryNow = trigger
				return () => {}
			},
		})
		startPush(deps)
		await flush()

		// NetInfo reports the current state right away: too soon, nothing happens.
		retryNow()
		await flush()
		expect(channels.calls.count).toBe(1)

		// Second failure at 30 s: the timer now waits 60 s more.
		await clock.advance(30_000)
		expect(channels.calls.count).toBe(2)

		// The network comes back 10 s later: still inside the 30 s gap.
		await clock.advance(10_000)
		retryNow()
		await flush()
		expect(channels.calls.count).toBe(2)

		// Back again 25 s later: retried at once, long before the timer.
		await clock.advance(25_000)
		retryNow()
		await flush()
		expect(channels.calls.count).toBe(3)
		expect(registered).toHaveLength(1)
		expect(clock.pendingCount).toBe(0)
	})

	it('refused twice, then accepted: one device.register, state registered', async () => {
		const clock = fakeClock()
		const fcm = scriptedProvider('fcm', [
			new Error('FCM Registration failed!'),
			new Error('FCM Registration failed!'),
			'fcm-token',
		])
		const { deps, registered } = fakeStartPushDeps({
			providers: [fcm.provider],
			fetchAnnouncedChannels: async () => ['fcm'],
			timers: clock.timers,
		})
		startPush(deps)
		await flush()
		expect(getPushDiagnosticsState()).toEqual({
			status: 'retrying',
			channel: 'fcm',
			message: 'FCM Registration failed!',
		})

		await clock.advance(30_000)
		expect(fcm.starts).toBe(2)
		await clock.advance(60_000)
		expect(fcm.starts).toBe(3)
		expect(registered).toEqual([{ channel: 'fcm', address: 'fcm-token' }])
		expect(getPushDiagnosticsState()).toMatchObject({ status: 'registered' })

		await clock.advance(3_600_000)
		expect(fcm.starts).toBe(3)
		expect(clock.pendingCount).toBe(0)
	})

	it('retries a failed device.register with the same address, without a new token', async () => {
		const clock = fakeClock()
		const fcm = scriptedProvider('fcm', ['fcm-token'])
		let registerCalls = 0
		const { deps } = fakeStartPushDeps({
			providers: [fcm.provider],
			fetchAnnouncedChannels: async () => ['fcm'],
			timers: clock.timers,
			registerAddress: async () => {
				registerCalls += 1
				if (registerCalls === 1) throw new Error('HTTP 502')
			},
		})
		startPush(deps)
		await flush()
		expect(getPushDiagnosticsState()).toMatchObject({ status: 'retrying', message: 'HTTP 502' })

		await clock.advance(30_000)
		expect(registerCalls).toBe(2)
		expect(fcm.starts).toBe(1)
		expect(getPushDiagnosticsState()).toMatchObject({ status: 'registered', channel: 'fcm' })
	})

	it('handles a push once after three attempts', async () => {
		const clock = fakeClock()
		const fcm = scriptedProvider('fcm', [new Error('refused'), new Error('refused'), 'fcm-token'])
		const { deps, displayed } = fakeStartPushDeps({
			providers: [fcm.provider],
			fetchAnnouncedChannels: async () => ['fcm'],
			timers: clock.timers,
		})
		startPush(deps)
		await flush()
		await clock.advance(90_000)
		expect(fcm.starts).toBe(3)

		fcm.emitMessage(
			JSON.stringify({
				code: 'ASSIGNMENT_CHANGED',
				operationId: 'op-1',
				logEntryId: 'log-1',
				level: '2',
				target: 'Me',
				renderMode: 'alert',
			}),
		)
		await flush()
		expect(displayed).toHaveLength(1)
	})

	it('stops every retry and listener on sign-out', async () => {
		const clock = fakeClock()
		let unsubscribed = false
		const fcm = scriptedProvider('fcm', [new Error('refused')])
		const { deps } = fakeStartPushDeps({
			providers: [fcm.provider],
			fetchAnnouncedChannels: async () => ['fcm'],
			timers: clock.timers,
			subscribeToRetryTriggers: () => () => {
				unsubscribed = true
			},
		})
		const stop = startPush(deps)
		await flush()
		stop()

		await clock.advance(3_600_000)
		expect(fcm.starts).toBe(1)
		expect(fcm.stops).toBe(1)
		expect(unsubscribed).toBe(true)
		expect(clock.pendingCount).toBe(0)
	})

	it('does not retry when the server answers without the channel', async () => {
		const clock = fakeClock()
		const fcm = scriptedProvider('fcm', ['fcm-token'])
		const channels = channelsAnswering(['unifiedpush'])
		const { deps } = fakeStartPushDeps({
			providers: [fcm.provider],
			fetchAnnouncedChannels: channels.fetch,
			timers: clock.timers,
		})
		startPush(deps)
		await flush()
		await clock.advance(3_600_000)

		expect(channels.calls.count).toBe(1)
		expect(fcm.starts).toBe(0)
		expect(getPushDiagnosticsState()).toEqual({ status: 'channel-not-announced', channel: 'fcm' })
	})

	it('does not retry, nor show an error, on a phone without Google services', async () => {
		const clock = fakeClock()
		const fcm = scriptedProvider('fcm', ['unavailable'])
		const { deps } = fakeStartPushDeps({
			providers: [fcm.provider],
			fetchAnnouncedChannels: async () => ['fcm'],
			timers: clock.timers,
		})
		startPush(deps)
		await flush()
		await clock.advance(3_600_000)

		expect(fcm.starts).toBe(1)
		expect(getPushDiagnosticsState()).toEqual({ status: 'no-provider-available', channel: null })
	})

	it('retries the same way on iPhone when the APNs token fails', async () => {
		const clock = fakeClock()
		const requestToken = jest
			.fn<Promise<string>, []>()
			.mockRejectedValueOnce(new Error('no network'))
			.mockResolvedValue('aa11')
		const registrar: ApnsRegistrar = {
			requestToken,
			onToken: () => () => {},
			onMessage: () => () => {},
		}
		const { deps, registered } = fakeStartPushDeps({
			providers: [createApnsProvider(() => registrar)],
			fetchAnnouncedChannels: async () => ['apns'],
			timers: clock.timers,
		})
		startPush(deps)
		await flush()
		expect(getPushDiagnosticsState()).toMatchObject({ status: 'retrying', channel: 'apns' })

		await clock.advance(30_000)
		expect(requestToken).toHaveBeenCalledTimes(2)
		expect(registered).toEqual([{ channel: 'apns', address: 'aa11' }])
	})

	it('counts a token that never comes as a failed attempt after 60 s', async () => {
		const clock = fakeClock()
		let starts = 0
		const silent: PushProvider = {
			channel: 'apns',
			isAvailable: () => true,
			start: (h) => {
				starts += 1
				if (starts === 2) queueMicrotask(() => h.onAddress('aa11'))
			},
			stop: () => {},
		}
		const { deps, registered } = fakeStartPushDeps({
			providers: [silent],
			fetchAnnouncedChannels: async () => ['apns'],
			timers: clock.timers,
		})
		startPush(deps)
		await flush()
		await clock.advance(60_000)
		expect(getPushDiagnosticsState()).toMatchObject({ status: 'retrying', channel: 'apns' })

		await clock.advance(30_000)
		expect(starts).toBe(2)
		expect(registered).toEqual([{ channel: 'apns', address: 'aa11' }])
		expect(clock.pendingCount).toBe(0)
	})

	it('ignores a late failure from an earlier start', async () => {
		const clock = fakeClock()
		const started: PushProviderHandlers[] = []
		const provider: PushProvider = {
			channel: 'fcm',
			isAvailable: () => true,
			start: (h) => {
				started.push(h)
				if (started.length === 1) queueMicrotask(() => h.onError(new Error('refused')))
			},
			stop: () => {},
		}
		const { deps } = fakeStartPushDeps({
			providers: [provider],
			fetchAnnouncedChannels: async () => ['fcm'],
			timers: clock.timers,
		})
		startPush(deps)
		await flush()
		await clock.advance(30_000)
		expect(started).toHaveLength(2)

		started[0]?.onError(new Error('late'))
		await clock.advance(59_999)
		expect(started).toHaveLength(2)
		expect(getPushDiagnosticsState()).toMatchObject({ status: 'retrying', message: 'refused' })
	})

	it('logs the first failure, each change of cause and the success, never the address', async () => {
		const clock = fakeClock()
		const fcm = scriptedProvider('fcm', [new Error('refused'), new Error('refused'), 'fcm-secret'])
		const channels = channelsAnswering(unavailableServer(), ['fcm'])
		const logged: string[] = []
		const { deps } = fakeStartPushDeps({
			providers: [fcm.provider],
			fetchAnnouncedChannels: channels.fetch,
			timers: clock.timers,
			log: (level, message) => logged.push(`${level} ${message}`),
		})
		startPush(deps)
		await flush()
		await clock.advance(30_000 + 60_000 + 120_000)

		expect(logged).toEqual([
			'warn push registration failed (channels: HTTP 503), retrying',
			'warn push registration failed (token: refused), retrying',
			'info push registered on fcm after 4 attempt(s)',
		])
		expect(logged.join('\n')).not.toContain('fcm-secret')
	})
})
