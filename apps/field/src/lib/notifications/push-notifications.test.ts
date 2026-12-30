// device-address.ts persists through AsyncStorage — mocked here the same way
// active-operation.test.ts does, since it isn't globally mocked in jest.setup.js.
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

import { clearPushRegistration, persistPushRegistration } from './device-address'
import { getPushDiagnosticsState, resetPushDiagnosticsStateForTests } from './push-diagnostics'
import { resetPushMessageDedupForTests } from './push-message'
import { startPush } from './push-notifications'
import { fakeStartPushDeps as deps, fakeProvider } from './push-notifications.test-helpers'

const payload = {
	code: 'ASSIGNMENT_CHANGED',
	operationId: 'op-1',
	logEntryId: 'log-1',
	level: '2',
	target: 'Me',
	renderMode: 'alert',
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 0))

beforeEach(async () => {
	resetPushDiagnosticsStateForTests()
	resetPushMessageDedupForTests()
	await clearPushRegistration()
})

describe('startPush', () => {
	it('does nothing when no provider is available (no error, no call)', async () => {
		const unavailable = fakeProvider('unifiedpush', false)
		const { deps: d, registered } = deps({
			providers: [unavailable.provider],
			fetchAnnouncedChannels: async () => ['unifiedpush'],
		})
		startPush(d)
		await tick()
		expect(unavailable.startCalls).toBe(0)
		expect(registered).toHaveLength(0)
		expect(getPushDiagnosticsState()).toEqual({ status: 'no-provider-available', channel: null })
	})

	it('skips a provider whose channel the server does not announce', async () => {
		const fake = fakeProvider('apns')
		const { deps: d } = deps({
			providers: [fake.provider],
			fetchAnnouncedChannels: async () => ['unifiedpush'],
		})
		startPush(d)
		await tick()
		expect(fake.startCalls).toBe(0)
		expect(getPushDiagnosticsState()).toEqual({ status: 'channel-not-announced', channel: 'apns' })
	})

	it('registers a fresh address with the device registry', async () => {
		const fake = fakeProvider('unifiedpush')
		const { deps: d, registered } = deps({
			providers: [fake.provider],
			fetchAnnouncedChannels: async () => ['unifiedpush'],
		})
		startPush(d)
		await tick()
		fake.emitAddress('https://ntfy.example.test/up/abc')
		await tick()
		expect(registered).toEqual([
			{ channel: 'unifiedpush', address: 'https://ntfy.example.test/up/abc' },
		])
		expect(getPushDiagnosticsState()).toEqual({
			status: 'registered',
			channel: 'unifiedpush',
			addressPreview: 'https://ntfy…',
		})
	})

	it('registers a renewed address the same way as the first one', async () => {
		const fake = fakeProvider('unifiedpush')
		const { deps: d, registered } = deps({
			providers: [fake.provider],
			fetchAnnouncedChannels: async () => ['unifiedpush'],
		})
		startPush(d)
		await tick()
		fake.emitAddress('https://ntfy.example.test/up/first')
		await tick()
		fake.emitAddress('https://ntfy.example.test/up/renewed')
		await tick()
		expect(registered.map((r) => r.address)).toEqual([
			'https://ntfy.example.test/up/first',
			'https://ntfy.example.test/up/renewed',
		])
	})

	it('deregisters the address when the provider revokes it', async () => {
		const fake = fakeProvider('unifiedpush')
		const { deps: d, deregistered } = deps({
			providers: [fake.provider],
			fetchAnnouncedChannels: async () => ['unifiedpush'],
		})
		startPush(d)
		await tick()
		fake.emitAddress('https://ntfy.example.test/up/abc')
		await tick()
		fake.emitAddressRevoked()
		await tick()
		expect(deregistered).toEqual(['https://ntfy.example.test/up/abc'])
	})

	it('deregisters the previous address when the selected provider changed since last launch', async () => {
		const fake = fakeProvider('unifiedpush')
		await persistPushRegistration({ channel: 'apns', address: 'apns-token-old' })
		const { deps: d, deregistered } = deps({
			providers: [fake.provider],
			fetchAnnouncedChannels: async () => ['unifiedpush'],
		})
		startPush(d)
		await tick()
		expect(deregistered).toEqual(['apns-token-old'])
	})

	it('does not deregister anything when the selected provider is unchanged since last launch', async () => {
		const fake = fakeProvider('unifiedpush')
		await persistPushRegistration({
			channel: 'unifiedpush',
			address: 'https://ntfy.example.test/up/same',
		})
		const { deps: d, deregistered } = deps({
			providers: [fake.provider],
			fetchAnnouncedChannels: async () => ['unifiedpush'],
		})
		startPush(d)
		await tick()
		expect(deregistered).toHaveLength(0)
	})

	it('renders an incoming alert as a categorical notification', async () => {
		const fake = fakeProvider('unifiedpush')
		const { deps: d, displayed } = deps({
			providers: [fake.provider],
			fetchAnnouncedChannels: async () => ['unifiedpush'],
		})
		startPush(d)
		await tick()
		fake.emitMessage(JSON.stringify(payload))
		await tick()
		expect(displayed).toHaveLength(1)
		expect(displayed[0]?.title).toBe('field.notifications.push.assignment.title')
	})

	it('renders each push in its family', async () => {
		const fake = fakeProvider('unifiedpush')
		const { deps: d, displayed } = deps({
			providers: [fake.provider],
			fetchAnnouncedChannels: async () => ['unifiedpush'],
		})
		startPush(d)
		await tick()
		fake.emitMessage(
			JSON.stringify({
				...payload,
				logEntryId: 'c',
				code: 'ALERT_RAISED',
				renderMode: 'critical',
				family: 'sos',
			}),
		)
		fake.emitMessage(JSON.stringify({ ...payload, logEntryId: 'o' }))
		await tick()
		expect(displayed.map((n) => [n.title, n.family])).toEqual([
			['field.notifications.push.alert.title', 'sos'],
			['field.notifications.push.assignment.title', 'information'],
		])
	})

	it('dedupes a repeated logEntryId (push after the same in-app event)', async () => {
		const fake = fakeProvider('unifiedpush')
		const { deps: d, displayed } = deps({
			providers: [fake.provider],
			fetchAnnouncedChannels: async () => ['unifiedpush'],
		})
		startPush(d)
		await tick()
		fake.emitMessage(JSON.stringify(payload))
		fake.emitMessage(JSON.stringify(payload))
		await tick()
		expect(displayed).toHaveLength(1)
	})

	it('ignores a malformed push and a non-alert render mode', async () => {
		const fake = fakeProvider('unifiedpush')
		const { deps: d, displayed } = deps({
			providers: [fake.provider],
			fetchAnnouncedChannels: async () => ['unifiedpush'],
		})
		startPush(d)
		await tick()
		fake.emitMessage('not json')
		fake.emitMessage(JSON.stringify({ ...payload, renderMode: 'silent-refresh' }))
		await tick()
		expect(displayed).toHaveLength(0)
	})
})
