import { poiArrivalCollapseKey } from '@faufil/domain'
import {
	QueryClient,
	QueryClientProvider,
	focusManager,
	notifyManager,
	useQuery,
} from '@tanstack/react-query'
import { createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

import type { LocationReading } from '../lib/location/types'
import { presentPoiArrival } from '../lib/notifications/poi-arrival'
import { handlePushMessage, resetPushMessageDedupForTests } from '../lib/notifications/push-message'
import { resetShownNotificationKeysForTests } from '../lib/notifications/shown-notification-keys'
import { useTRPC } from '../lib/trpc'
import {
	BACKGROUND_REFRESH_INTERVAL_MS,
	useBackgroundDestinationRefresh,
} from './useBackgroundDestinationRefresh'
import type { FieldOutboxApi } from './useFieldOutbox'
import { usePoiArrivalDetection } from './usePoiArrivalDetection'

// A Tour with automatic advance, the phone in a pocket: the app lives in the
// background, its realtime stream closed and its polls suspended. The server moves the
// dispatch to the next point; the next arrival must still be detected here, under its name.

interface Destination {
	id: string
	poiName: string
	lat: number
	lon: number
	arrivedAt: string | null
}

const FIRST = { id: 'dispatch-1', poiName: 'Fourche #1', lat: 45.75, lon: 4.85, arrivedAt: null }
const SECOND = { id: 'dispatch-2', poiName: 'Fourche #2', lat: 45.76, lon: 4.86, arrivedAt: null }

let mockServerDestination: Destination | null = FIRST
let mockDestinationAnswer: () => Promise<Destination | null> = async () => mockServerDestination
const mockDestinationRequests = jest.fn()
const mockMissionRequests = jest.fn()

let mockAppActive = false
jest.mock('./useAppStateActive', () => ({ useAppStateActive: () => mockAppActive }))

jest.mock('../lib/trpc', () => {
	const destination = {
		queryKey: () => ['poi-current'],
		queryOptions: () => ({
			queryKey: ['poi-current'],
			queryFn: () => {
				mockDestinationRequests()
				return mockDestinationAnswer()
			},
		}),
	}
	const mission = {
		queryKey: () => ['mission-context'],
		queryOptions: () => ({
			queryKey: ['mission-context'],
			queryFn: async () => {
				mockMissionRequests()
				return { destination: mockServerDestination?.poiName ?? null }
			},
		}),
	}
	const trpc = { poiAssignment: { myCurrent: destination }, field: { missionContext: mission } }
	return { useTRPC: () => trpc }
})

const outbox = {
	submit: jest.fn(async () => ({ kind: 'sent' as const })),
} as unknown as FieldOutboxApi
const displayed: string[] = []
function onDetected(arrival: { poiAssignmentId: string; poiName: string }) {
	presentPoiArrival(arrival, {
		display: async (_id, title) => {
			displayed.push(title)
		},
		t: (key, options) => `${key} ${String(options?.poiName ?? '')}`.trim(),
		activeTab: 'Map',
		appActive: false,
	})
}

interface ProbeProps {
	refresh: boolean
	operationId: string | null
	paused: boolean
	lastReading: LocationReading | null
}

function Probe({ refresh, operationId, paused, lastReading }: ProbeProps) {
	const trpc = useTRPC()
	// `useMissionNotification`'s query, mounted as in MainTabs.
	const { data: mission } = useQuery(
		trpc.field.missionContext.queryOptions({ operationId: 'op-1' }),
	)
	latestMission = mission
	usePoiArrivalDetection({ operationId: 'op-1', lastReading, outbox, onDetected })
	return refresh ? createElement(Refresher, { operationId, paused, lastReading }) : null
}

function Refresher({ operationId, paused, lastReading }: Omit<ProbeProps, 'refresh'>) {
	useBackgroundDestinationRefresh(operationId, paused, lastReading)
	return null
}
let latestMission: unknown

function at(point: { lat: number; lon: number }): LocationReading {
	return {
		lat: point.lat,
		lon: point.lon,
		accuracy: 10,
		heading: null,
		speed: null,
		batteryLevel: null,
		capturedAt: new Date('2026-12-27T10:00:00Z'),
	}
}
const onTheWay = at({ lat: 45.7, lon: 4.8 })

// React-query hands results to components on a `setTimeout(0)`, which a loaded run can push
// past the `act` that waits for them.
beforeAll(() => notifyManager.setScheduler((callback) => callback()))
afterAll(() => notifyManager.setScheduler((callback) => setTimeout(callback, 0)))

let now = 1_000_000
let renderer: TestRenderer.ReactTestRenderer
let props: ProbeProps

async function mount(initial: Partial<ProbeProps> = {}) {
	const client = new QueryClient({ defaultOptions: { queries: { gcTime: 0, retry: false } } })
	props = { refresh: true, operationId: 'op-1', paused: false, lastReading: null, ...initial }
	await act(async () => {
		renderer = TestRenderer.create(
			createElement(QueryClientProvider, { client }, createElement(Probe, props)),
		)
	})
	// The app went to the background once the first answers were in.
	focusManager.setFocused(false)
	mockDestinationRequests.mockClear()
	mockMissionRequests.mockClear()
	return client
}

async function fix(reading: LocationReading, client: QueryClient) {
	props = { ...props, lastReading: { ...reading, capturedAt: new Date(now) } }
	await act(async () => {
		renderer.update(createElement(QueryClientProvider, { client }, createElement(Probe, props)))
	})
}

beforeEach(() => {
	jest.clearAllMocks()
	mockServerDestination = FIRST
	mockDestinationAnswer = async () => mockServerDestination
	mockAppActive = false
	displayed.length = 0
	resetShownNotificationKeysForTests()
	resetPushMessageDedupForTests()
	jest.spyOn(Date, 'now').mockImplementation(() => now)
	now += 10 * BACKGROUND_REFRESH_INTERVAL_MS
})

afterEach(() => {
	act(() => renderer.unmount())
	focusManager.setFocused(undefined)
	jest.restoreAllMocks()
})

describe('useBackgroundDestinationRefresh', () => {
	it('without it, the arrival at the new destination goes unseen (the bug)', async () => {
		const client = await mount({ refresh: false })
		mockServerDestination = SECOND
		now += 60_000
		await fix(at(SECOND), client)
		expect(outbox.submit).not.toHaveBeenCalledWith(
			expect.objectContaining({ poiAssignmentId: SECOND.id }),
		)
		expect(displayed).toEqual([])
	})

	it('detects the arrival at the new destination, named, and the push adds none', async () => {
		const client = await mount()
		mockServerDestination = SECOND
		await fix(onTheWay, client)
		now += BACKGROUND_REFRESH_INTERVAL_MS
		await fix(at(SECOND), client)
		await fix(at(SECOND), client)

		expect(displayed).toEqual(['field.notifications.arrivalTitle Fourche #2'])
		const push = {
			code: 'POI_ASSIGNMENT_ARRIVED',
			operationId: 'op-1',
			logEntryId: 'log-arrived',
			level: '1',
			target: 'Me',
			renderMode: 'alert',
			collapseKey: poiArrivalCollapseKey(SECOND.id),
		}
		const displayPush = jest.fn(async () => {})
		await handlePushMessage(JSON.stringify(push), { translate: (key) => key, displayPush })
		expect(displayPush).not.toHaveBeenCalled()
	})

	it('brings the mission notification its new destination', async () => {
		const client = await mount()
		mockServerDestination = SECOND
		await fix(onTheWay, client)
		expect(latestMission).toEqual({ destination: 'Fourche #2' })
	})

	it('asks the server twice at most for 60 fixes in one minute', async () => {
		const client = await mount()
		for (let second = 0; second < 60; second++) {
			await fix(onTheWay, client)
			now += 1000
		}
		expect(mockDestinationRequests).toHaveBeenCalledTimes(2)
		expect(mockMissionRequests).toHaveBeenCalledTimes(2)
	})

	it('does not pile requests up while the server does not answer', async () => {
		const client = await mount()
		mockDestinationAnswer = () => new Promise<never>(() => {})
		for (let second = 0; second < 120; second++) {
			await fix(onTheWay, client)
			now += 1000
		}
		expect(mockDestinationRequests).toHaveBeenCalledTimes(1)
	})

	it.each([
		['during a Pause', { paused: true }],
		['when tracking is off', { operationId: null }],
	])('asks nothing %s', async (_label, state) => {
		const client = await mount(state)
		for (let second = 0; second < 60; second++) {
			await fix(onTheWay, client)
			now += 1000
		}
		expect(mockDestinationRequests).not.toHaveBeenCalled()
		expect(mockMissionRequests).not.toHaveBeenCalled()
	})

	it('leaves the foreground to the usual polls and realtime events', async () => {
		mockAppActive = true
		const client = await mount()
		await fix(onTheWay, client)
		expect(mockDestinationRequests).not.toHaveBeenCalled()
		expect(mockMissionRequests).not.toHaveBeenCalled()
	})
})
