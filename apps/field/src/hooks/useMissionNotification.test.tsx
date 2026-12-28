import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

import type { LocationReading } from '../lib/location/types'
import { useMissionNotification } from './useMissionNotification'

// The map freezes its reading in the background; the mission notification, which
// the user sees on the lock screen, keeps following every reading.

const mockRenderTrackingNotifications = jest.fn(async (..._args: unknown[]) => {})
const MISSION_CONTEXT = { kind: 'fixture' }

let mockAppActive = true
jest.mock('./useAppStateActive', () => ({ useAppStateActive: () => mockAppActive }))
jest.mock('./useFieldRealtimeEvent', () => ({ useFieldRealtimeEvent: () => undefined }))
jest.mock('react-i18next', () => ({
	useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'fr' } }),
}))
jest.mock('../lib/mission-context', () => ({ persistMissionContext: async () => {} }))
jest.mock('../lib/notifications', () => ({ ensureMissionNotificationChannel: async () => {} }))
jest.mock('../lib/notifications/tracking-render', () => ({
	cancelTrackingNotifications: async () => {},
	renderTrackingNotifications: (...args: unknown[]) => mockRenderTrackingNotifications(...args),
}))
jest.mock('../lib/connectivity', () => ({ onConnectivityChange: () => () => {} }))
// The view has its own tests (mission-notification.test.ts); only its reading matters here.
jest.mock('../lib/notifications/mission-notification', () => ({
	buildMissionNotification: (_context: unknown, reading: LocationReading | null) => ({ reading }),
}))
jest.mock('../lib/trpc', () => ({
	useTRPC: () => ({
		field: {
			missionContext: {
				queryOptions: (_input: unknown, opts: object) => ({
					queryKey: ['missionContext'],
					queryFn: () => Promise.resolve(MISSION_CONTEXT),
					initialData: MISSION_CONTEXT,
					...opts,
				}),
			},
		},
	}),
}))

function reading(lat: number): LocationReading {
	return {
		lat,
		lon: 4.85,
		accuracy: 10,
		heading: null,
		speed: null,
		batteryLevel: null,
		capturedAt: new Date('2026-12-24T08:00:00Z'),
	}
}

function Probe({ lastReading }: { lastReading: LocationReading }) {
	useMissionNotification({ operationId: 'op-1', lastReading, lastReportedAt: null })
	return null
}

const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: 0, retry: false } } })

function element(lastReading: LocationReading) {
	return createElement(
		QueryClientProvider,
		{ client: queryClient },
		createElement(Probe, { lastReading }),
	)
}

function lastRenderedReading() {
	const calls = mockRenderTrackingNotifications.mock.calls
	return (calls[calls.length - 1][0] as { reading: LocationReading }).reading
}

afterEach(() => {
	queryClient.clear()
})

describe('useMissionNotification in the background', () => {
	it('builds the notification from each reading received in the background', async () => {
		mockAppActive = false
		let renderer!: TestRenderer.ReactTestRenderer
		await act(async () => {
			renderer = TestRenderer.create(element(reading(45.75)))
		})
		expect(lastRenderedReading().lat).toBe(45.75)

		for (const lat of [45.751, 45.752, 45.753]) {
			await act(async () => {
				renderer.update(element(reading(lat)))
			})
			expect(lastRenderedReading().lat).toBe(lat)
		}

		await act(async () => {
			renderer.unmount()
		})
	})
})
