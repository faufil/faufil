import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AppState } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { presentOwnPoiArrival } from '../lib/notifications/poi-arrival'
import type { MainTabParamList } from '../navigation'
import { FieldRealtimeProvider } from './useFieldRealtimeEvent'
import { type PoiArrival, usePoiArrivalNotification } from './usePoiArrivalNotification'

// Every fixture below is what the server really answers. `markPoiAssignmentArrived`
// writes `arrivedAt` and `endedAt` together, so after an arrival `poiAssignment.myCurrent`
// answers `null`: it never shows an arrived destination. What does reach the phone is the
// realtime `poiAssignment.arrived` event (the PoiAssignment row plus resolved names), and
// the phone's own detection calling `notify`.

const mockEnsureChannel = jest.fn(() => Promise.resolve())
const mockDisplay = jest.fn((_id: string, _title: string, _body: string) => Promise.resolve())
const mockFamilies: string[] = []
jest.mock('../lib/notifications', () => ({
	ensureFamilyNotificationChannels: () => mockEnsureChannel(),
	displayFamilyNotification: (n: { id: string; title: string; body: string; family: string }) => {
		mockFamilies.push(n.family) // An arrival is a Destination
		return mockDisplay(n.id, n.title, n.body)
	},
}))

let capturedOnData: ((event: unknown) => void) | undefined
jest.mock('@trpc/tanstack-react-query', () => ({
	useSubscription: (options: { onData?: (event: unknown) => void }) => {
		capturedOnData = options.onData
		return undefined
	},
}))
jest.mock('./useAppStateActive', () => ({ useAppStateActive: () => true }))

interface Destination {
	id: string
	poiName: string
	arrivedAt: null
}
let mockDestination: Destination | null = null

// `queryFn` reads `mockDestination` live, so a refetch sees what the server answers now.
jest.mock('../lib/trpc', () => ({
	useTRPC: () => ({
		poiAssignment: {
			myCurrent: {
				queryOptions: () => ({
					queryKey: ['poi-current'],
					queryFn: () => Promise.resolve(mockDestination),
					initialData: mockDestination,
				}),
			},
		},
		realtime: { subscribeField: { subscriptionOptions: (_input: unknown, opts: unknown) => opts } },
	}),
}))

// Ids are unique per test: the dedup set is module-level, like on the phone.
let counter = 0
function nextId() {
	counter += 1
	return `poi-assignment-${counter}`
}

function inTransit(id: string): Destination {
	return { id, poiName: 'Poste avancé', arrivedAt: null }
}

// The event the server emits (`emitPoiAssignmentArrived`): the ended row plus names.
function arrivedEvent(id: string) {
	return {
		type: 'poiAssignment.arrived',
		id,
		operationId: 'op-1',
		assetId: 'asset-1',
		arrivedAt: '2026-12-23T10:00:00.000Z',
		endedAt: '2026-12-23T10:00:00.000Z',
		assetName: 'VL 1',
		destinationName: 'Poste avancé',
	}
}

let notify: (arrival: PoiArrival) => void = () => {}
function Probe({ activeTab }: { activeTab: keyof MainTabParamList }) {
	notify = usePoiArrivalNotification({ operationId: 'op-1', activeTab })
	return null
}

async function settle() {
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 0))
	})
}

async function render(activeTab: keyof MainTabParamList = 'Map') {
	const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } })
	await act(async () => {
		TestRenderer.create(
			<QueryClientProvider client={queryClient}>
				<FieldRealtimeProvider operationId="op-1">
					<Probe activeTab={activeTab} />
				</FieldRealtimeProvider>
			</QueryClientProvider>,
		)
	})
	await settle()
	return queryClient
}

// The server ended the dispatch: the next poll answers `null`.
async function pollAfterArrival(queryClient: QueryClient) {
	mockDestination = null
	await act(async () => {
		await queryClient.refetchQueries({ queryKey: ['poi-current'] })
	})
	await settle()
}

async function emit(event: unknown) {
	await act(async () => {
		capturedOnData?.(event)
	})
	await settle()
}

function setAppState(state: 'active' | 'background') {
	Object.defineProperty(AppState, 'currentState', { value: state, configurable: true })
}

beforeEach(() => {
	jest.clearAllMocks()
	mockDestination = null
	capturedOnData = undefined
	setAppState('active')
})

describe('usePoiArrivalNotification', () => {
	it('ensures the notification channel once mounted', async () => {
		await render()
		expect(mockEnsureChannel).toHaveBeenCalledTimes(1)
	})

	it("notifies when the arrival event for this Moyen's dispatch lands", async () => {
		const id = nextId()
		mockDestination = inTransit(id)
		await render()

		await emit(arrivedEvent(id))

		expect(mockFamilies.at(-1)).toBe('destination')
		expect(mockDisplay).toHaveBeenCalledTimes(1)
		expect(mockDisplay).toHaveBeenCalledWith(
			`poi-arrival:${id}`,
			expect.any(String),
			expect.any(String),
		)
	})

	it('still notifies when a poll already answered null before the event landed', async () => {
		const id = nextId()
		mockDestination = inTransit(id)
		const queryClient = await render()

		await pollAfterArrival(queryClient)
		await emit(arrivedEvent(id))

		expect(mockDisplay).toHaveBeenCalledTimes(1)
	})

	it("ignores another Moyen's arrival", async () => {
		mockDestination = inTransit(nextId())
		await render()

		await emit(arrivedEvent(nextId()))

		expect(mockDisplay).not.toHaveBeenCalled()
	})

	it('shows one notification when the phone detected the arrival and the event follows', async () => {
		const id = nextId()
		mockDestination = inTransit(id)
		await render()

		await act(async () => notify({ poiAssignmentId: id, poiName: 'Poste avancé' }))
		await emit(arrivedEvent(id))

		expect(mockDisplay).toHaveBeenCalledTimes(1)
	})

	it('stays silent on the phone that pressed "Je suis arrivé" (a gesture, not news)', async () => {
		const id = nextId()
		mockDestination = inTransit(id)
		await render()

		presentOwnPoiArrival({ poiAssignmentId: id, poiName: 'Poste avancé' })
		await emit(arrivedEvent(id))

		expect(mockDisplay).not.toHaveBeenCalled()
	})

	it('notifies on detection with no network: no event, no poll needed', async () => {
		const id = nextId()
		mockDestination = inTransit(id)
		await render()

		await act(async () => notify({ poiAssignmentId: id, poiName: 'Poste avancé' }))

		expect(mockDisplay).toHaveBeenCalledTimes(1)
	})

	it('stays silent while "Moi" is on screen with the app in the foreground', async () => {
		const id = nextId()
		mockDestination = inTransit(id)
		await render('Me')

		await emit(arrivedEvent(id))

		expect(mockDisplay).not.toHaveBeenCalled()
	})

	it('notifies with "Moi" left open when the app is in the background', async () => {
		const id = nextId()
		mockDestination = inTransit(id)
		await render('Me')
		setAppState('background')

		await emit(arrivedEvent(id))

		expect(mockDisplay).toHaveBeenCalledTimes(1)
	})

	it('invalidates poiAssignment.myCurrent on any arrival event', async () => {
		mockDestination = inTransit(nextId())
		const queryClient = await render()
		const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries')

		await emit(arrivedEvent(nextId()))

		expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['poi-current'] })
	})
})
