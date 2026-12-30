// device-address.ts persists through AsyncStorage — mocked the same way
// push-notifications.test.ts does.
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

import { tripNotificationKey } from '@faufil/domain'

import { poiArrivalCollapseKey, presentPoiArrival } from './poi-arrival'
import { startPush } from './push-notifications'
import { fakeProvider, fakeStartPushDeps } from './push-notifications.test-helpers'
import { tripEventShows } from './trip-sequence'

const tick = () => new Promise((resolve) => setTimeout(resolve, 0))

// The push the server sends for an arrival (`buildNotificationPayload`).
function arrivalPush(poiAssignmentId: string, logEntryId: string) {
	return JSON.stringify({
		code: 'POI_ASSIGNMENT_ARRIVED',
		operationId: 'op-1',
		logEntryId,
		level: '2',
		target: 'Me',
		renderMode: 'alert',
		collapseKey: poiArrivalCollapseKey(poiAssignmentId),
	})
}

async function startedPush() {
	const fake = fakeProvider('unifiedpush')
	const harness = fakeStartPushDeps({
		providers: [fake.provider],
		fetchAnnouncedChannels: async () => ['unifiedpush'],
	})
	startPush(harness.deps)
	await tick()
	return { fake, displayed: harness.displayed }
}

function presentDeps(display: jest.Mock) {
	return { display, t: (key: string) => key, activeTab: 'Map' as const, appActive: true }
}

describe('one arrival notification per phone', () => {
	it('drops the push when the phone already showed the arrival', async () => {
		const display = jest.fn(async () => {})
		const { fake, displayed } = await startedPush()

		presentPoiArrival(
			{ poiAssignmentId: 'pa-local', poiName: 'Poste avancé' },
			presentDeps(display),
		)
		fake.emitMessage(arrivalPush('pa-local', 'log-1'))
		await tick()

		expect(display).toHaveBeenCalledTimes(1)
		expect(displayed).toHaveLength(0)
	})

	it('shows the push once, under the arrival key, and nothing for the later in-app doors', async () => {
		const display = jest.fn(async () => {})
		const { fake, displayed } = await startedPush()

		fake.emitMessage(arrivalPush('pa-push', 'log-2'))
		fake.emitMessage(arrivalPush('pa-push', 'log-2'))
		await tick()
		presentPoiArrival({ poiAssignmentId: 'pa-push', poiName: 'Poste avancé' }, presentDeps(display))

		expect(displayed).toEqual([
			expect.objectContaining({
				id: 'poi-arrival:pa-push',
				title: 'field.notifications.push.arrival.title',
			}),
		])
		expect(display).not.toHaveBeenCalled()
	})
})

// The arrival replaces the Moyen's trip notification, with the push's text and the name.
describe('the arrival in the trip notification', () => {
	const t = (key: string, options?: Record<string, unknown>) =>
		options?.poiName ? `${key} ${options.poiName}` : key

	it('shows under the Moyen’s trip id, the name in the title', () => {
		const display = jest.fn(async () => {})
		presentPoiArrival(
			{ poiAssignmentId: 'pa-trip', poiName: 'Fourche #5' },
			{ ...presentDeps(display), t, assetId: 'm1' },
		)
		expect(display).toHaveBeenCalledWith(
			tripNotificationKey('m1'),
			'field.notifications.arrivalTitle Fourche #5',
			'field.notifications.push.arrival.body',
		)
	})

	it('does not replace a newer destination with a late arrival', () => {
		const display = jest.fn(async () => {})
		tripEventShows('destination', 'pa-old')
		tripEventShows('destination', 'pa-new')
		presentPoiArrival(
			{ poiAssignmentId: 'pa-old', poiName: 'Fourche #4' },
			{ ...presentDeps(display), t, assetId: 'm1' },
		)
		expect(display).not.toHaveBeenCalled()
	})
})
