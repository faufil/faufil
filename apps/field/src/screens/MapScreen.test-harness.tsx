import type { RouteStep } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import TestRenderer, { act } from 'react-test-renderer'

import { useFieldOutbox } from '../hooks/useFieldOutbox'
import type { LocationReading } from '../lib/location/types'
import { type ColorScheme, ThemeProvider } from '../theme'
import { MapScreen } from './MapScreen'

// Shared setup for MapScreen's test suite, split by subject across
// MapScreen.<topic>.test.tsx files (mirroring the hooks/lib extracted from
// MapScreen.tsx itself). Every jest.mock call here registers against
// whichever test file imports this module first in its own import list —
// Jest's module registry is per test *file*, not global, so as long as each
// split file imports this harness before importing MapScreen (or anything
// that transitively imports the real @maplibre/maplibre-react-native etc.),
// the mocks below apply exactly as they did when this was all one file.
// Not named `*.test.tsx` on purpose: this file carries no `describe`/`it` of
// its own and must not be picked up as a suite by itself.

// Cold-cache JIT overhead on this dependency-heavy file's first test —
// same reasoning/precedent as AssetScreen.test.tsx's own jest.setTimeout.
jest.setTimeout(30_000)

// @maplibre/maplibre-react-native renders native views with no JS side: plain
// react-native Views stand in, so MapScreen's own JS logic can be exercised. `Map` forwards
// `onRegionDidChange`/testID so a test can simulate a viewport event like a real gesture.
// The Camera is a `forwardRef` exposing `flyTo`/`fitBounds` (the real
// `CameraRef` shape); the Map gives `getViewState`, read before « Voir la zone ».
export const mockCameraFlyTo = jest.fn()
export const mockFitBounds = jest.fn()
export const mockViewState = jest.fn(async () => ({ center: [4.85, 45.75], zoom: 13, bearing: 0 }))
// follow-up — the marker source's imperative handle: tapping a cluster
// calls `getClusterExpansionZoom(clusterId)` on it (MapScreen's expandCluster),
// so the mock source below is a forwardRef exposing this one method, same shape
// the real `GeoJSONSourceRef` declares and the same pattern as the Camera mock.
// The self-marker timers are gated on the app being foreground
// (`useAppStateActive`, via `useIntervalWhenActive`/`useAnimatedPosition`). Most of this
// suite exercises the foreground animation path, so this defaults to `true`; without it
// the AppState default in jsdom leaves the timers disabled and the marker frozen on its
// initial position. The background-specific behavior (Sentry FIELD-2) gets its own
// describe block (MapScreen.self-marker.test.tsx), flipping this per-test.
export const mockGetClusterExpansionZoom = jest.fn()
export const mockMapUnproject = jest.fn(async (_point: number[]) => [4.8512, 45.7531])
jest.mock('../hooks/useAppStateActive', () => ({ useAppStateActive: () => mockData.appActive }))
jest.mock('@maplibre/maplibre-react-native', () => {
	const react = require('react')
	const { View } = require('react-native')
	return {
		// Every prop forwarded, so a test can fire `onLongPress`,
		// `onRegionIsChanging`/`onRegionDidChange` or read `mapStyle`. `unproject`.
		Map: react.forwardRef(({ children, ...props }: { children: unknown }, ref: never) => {
			react.useImperativeHandle(ref, () => ({
				unproject: mockMapUnproject,
				getViewState: mockViewState,
			}))
			return react.createElement(View, props, children)
		}),
		Camera: react.forwardRef((_props: never, ref: never) => {
			react.useImperativeHandle(ref, () => ({ flyTo: mockCameraFlyTo, fitBounds: mockFitBounds }))
			return null
		}),
		// Renders only `children` into a plain View — `id`/`data`/`onPress` stay
		// fully inspectable via `.props` on the element found through
		// `findAllByType(GeoJSONSource)`/`findByProps({ id })` regardless (those
		// reflect what MapScreen.tsx actually passed in, not what this mock
		// does with them), same convention the self-marker's own tests
		// already established for reading a source's `data`.
		GeoJSONSource: react.forwardRef(({ children }: never, ref: never) => {
			react.useImperativeHandle(ref, () => ({
				getClusterExpansionZoom: mockGetClusterExpansionZoom,
			}))
			return react.createElement(View, null, children)
		}),
		Layer: () => null,
		// The self-marker's SDF sprite registration; a pure
		// declarative no-op here, same reasoning as `Layer` above (its
		// `images` prop is still inspectable via `.props` on the element
		// itself, nothing in this suite's tests needs to assert on it).
		Images: () => null,
		Marker: ({ children }: { children: unknown }) => react.createElement(View, null, children),
	}
})
// Re-exported (rather than each split file importing '@maplibre/maplibre-react-native'
// directly) so every consumer gets the mocked module above with no import-order
// dependency of its own: jest.mock calls are hoisted only within the file that
// literally writes them, so a split file importing the real package name before
// importing this harness would resolve the *real* module and crash immediately
// (no native binary to link in Jest) — this makes that ordering trap impossible.
export { Camera, GeoJSONSource, Layer } from '@maplibre/maplibre-react-native'

// Out of scope for this suite, same "hide out-of-scope children" convention
// AssetScreen.test.tsx already established for this exact component — its
// own acknowledge/arrive mutation wiring isn't part of this ticket. Captured
// via a spy instead of stubbed to `() => null` outright so tests can still
// assert MapScreen passes it the right `visible`/`poi`/`assignment` props
// when the MissionBanner is tapped (the behavior under test).
export const mockPoiDestinationSheet = jest.fn((_props: unknown) => null)
jest.mock('../components/PoiDestinationSheet', () => ({
	PoiDestinationSheet: (props: unknown) => mockPoiDestinationSheet(props),
}))

// Spy (not stubbed to null) so tests can assert MapScreen opens the Moyen
// detail sheet with the right asset when a Moyen marker is tapped.
export const mockAssetDetailSheet = jest.fn((_props: unknown) => null)
jest.mock('../components/AssetDetailSheet', () => ({
	AssetDetailSheet: (props: unknown) => mockAssetDetailSheet(props),
}))

// Same "spy, not stub to null" reasoning as PoiDestinationSheet above:
// CreatePoiSheet's own form behavior is out of scope here (its own test file
// covers it) — this only asserts MapScreen opens it with the right POI once
// created.
const mockCreatePoiSheet = jest.fn((_props: unknown) => null)
jest.mock('../components/CreatePoiSheet', () => ({
	CreatePoiSheet: (props: unknown) => mockCreatePoiSheet(props),
}))

// Same "spy, not stub to null" reasoning as the two sheets above:
// ZoneDetailsSheet's own rendering is out of scope here (its own test file
// covers it) — this only asserts MapScreen opens it with the right Zone once
// tapped.
export const mockZoneDetailsSheet = jest.fn((_props: unknown) => null)
jest.mock('../components/ZoneDetailsSheet', () => ({
	ZoneDetailsSheet: (props: unknown) => mockZoneDetailsSheet(props),
}))

// Same "spy, not stub" reasoning as the sheets above: the confirm sheet's
// own rendering has its own test; here we only assert MapScreen opens it with the
// right POI when a delete is requested.
export const mockDeletePoiConfirmSheet = jest.fn((_props: unknown) => null)
jest.mock('../components/DeletePoiConfirmSheet', () => ({
	DeletePoiConfirmSheet: (props: unknown) => mockDeletePoiConfirmSheet(props),
}))

// No OfflineManager mock here: the pack manager seam is, with no pack.
export const mockGetOperationPack = jest.fn((_id: string): Promise<unknown> => Promise.resolve())
export const mockDownloadOperationPack = jest.fn(
	// The listeners too, so a test can fire the native module's events.
	(_request: unknown, ..._listeners: unknown[]) => new Promise(() => {}),
)
jest.mock('../lib/offline-map-pack-manager', () => ({
	getOperationPack: (operationId: string) => mockGetOperationPack(operationId),
	downloadOperationPack: (...args: [unknown, ...unknown[]]) => mockDownloadOperationPack(...args),
	deleteOperationPack: () => Promise.resolve(),
	addPackListeners: () => Promise.resolve(),
	removePackListeners: () => {},
}))

// MapScreen reads the current user id via useFieldSession() to decide POI
// authorship; there's no <AuthClientProvider> in these render helpers (the real hook
// would throw reaching for one), so it's mocked to a stable session.
jest.mock('../hooks/useFieldSession', () => ({
	useFieldSession: () => ({
		session: { user: { id: 'user-me' } },
		source: 'live',
		isPending: false,
	}),
}))

// MapScreen reads the active ServerProfile (« Rues » URL); some tests change it.
export const mockProfileStyle = { url: 'https://tiles.openfreemap.org/styles/liberty' }
jest.mock('../lib/server-profile', () => ({
	useServerProfile: () => ({
		profile: {
			id: 'production',
			label: 'Production',
			apiUrl: 'https://api.faufil.app',
			requestOrigin: 'https://faufil.app',
			mapStyleUrl: mockProfileStyle.url,
		},
	}),
}))

// No native binary to link in the Jest environment; this
// screen only ever reaches the sensor through `useCompassHeading`
// (`lib/compass-heading.ts`'s own thin wrapper), so mocking one level above
// the raw untyped package is enough — no test here exercises the real
// native module.
export const mockCompassHeading = {
	start: jest.fn(),
	stop: jest.fn(),
}
jest.mock('../lib/compass-heading', () => ({
	__esModule: true,
	default: {
		start: (...args: unknown[]) => mockCompassHeading.start(...args),
		stop: (...args: unknown[]) => mockCompassHeading.stop(...args),
	},
}))

// Same one-level-above-the-native-module mocking as compass-heading:
// Navigation mode reaches the screen wake-lock only through `useKeepAwake`
// (`lib/keep-awake.ts`'s thin wrapper), so stubbing the wrapper is enough to
// assert the lock is acquired/released without any native binary to link.
export const mockKeepAwake = {
	activate: jest.fn(),
	deactivate: jest.fn(),
}
jest.mock('../lib/keep-awake', () => ({
	__esModule: true,
	default: {
		activate: (...args: unknown[]) => mockKeepAwake.activate(...args),
		deactivate: (...args: unknown[]) => mockKeepAwake.deactivate(...args),
	},
}))

// MapScreen's live updates now come from `useFieldRealtimeEvent`
// registering against `FieldRealtimeProvider`'s context, not a direct
// `useSubscription` call — rendered here with no surrounding Provider (same
// as every other screen test), so the hook silently no-ops (its own comment)
// and there's no SSE transport to stub out anymore.

// Same per-file AsyncStorage mock as route-notice-dismissal.test.ts/
// language.test.ts (no global mock exists in this repo's jest config).
jest.mock('@react-native-async-storage/async-storage', () => {
	let store: Record<string, string> = {}
	return {
		__esModule: true,
		default: {
			getItem: jest.fn((key: string) => Promise.resolve(store[key] ?? null)),
			setItem: jest.fn((key: string, value: string) => {
				store[key] = value
				return Promise.resolve()
			}),
			__clear: () => {
				store = {}
			},
		},
	}
})

export const OPERATION_ID = 'op-1'
export const DESTINATION_LAT = 45.75
export const DESTINATION_LON = 4.85

function poiFixture(
	overrides: Partial<{ id: string; lat: number | null; lon: number | null }> = {},
) {
	return {
		id: 'poi-1',
		operationId: OPERATION_ID,
		name: 'Poste de secours',
		poiTypeId: 'poi-type-1',
		lat: DESTINATION_LAT,
		lon: DESTINATION_LON,
		dangerous: false,
		createdAt: new Date().toISOString(),
		updatedAt: new Date().toISOString(),
		...overrides,
	}
}

export function poiTypeFixture() {
	return {
		id: 'poi-type-1',
		operationId: OPERATION_ID,
		name: 'Poste de secours',
		icon: 'Flag' as const,
		color: '#dc2626',
		createdAt: new Date().toISOString(),
		updatedAt: new Date().toISOString(),
	}
}

export function destinationFixture(
	overrides: Partial<{ acknowledgedAt: string | null; arrivedAt: string | null }> = {},
) {
	return {
		id: 'poi-assignment-1',
		operationId: OPERATION_ID,
		poiId: 'poi-1',
		assetId: 'asset-1',
		startedAt: new Date().toISOString(),
		endedAt: null,
		acknowledgedAt: null,
		arrivedAt: null,
		createdAt: new Date().toISOString(),
		updatedAt: new Date().toISOString(),
		poiName: 'Poste de secours',
		poiTypeId: 'poi-type-1',
		lat: DESTINATION_LAT,
		lon: DESTINATION_LON,
		...overrides,
	}
}

export function readingFixture(overrides: Partial<LocationReading> = {}): LocationReading {
	return {
		lat: DESTINATION_LAT,
		lon: DESTINATION_LON,
		accuracy: 10,
		heading: null,
		speed: null,
		batteryLevel: null,
		capturedAt: new Date('2026-07-26T10:00:00Z'),
		...overrides,
	}
}

export function routeFixture(
	overrides: Partial<{
		status: 'ok' | 'computing' | 'not_found' | 'unavailable'
		poiAssignmentId: string
		steps: RouteStep[] | null
	}> = {},
) {
	return {
		id: 'route-1',
		poiAssignmentId: 'poi-assignment-1',
		status: 'ok' as const,
		geometry: {
			type: 'LineString' as const,
			coordinates: [
				[DESTINATION_LON, DESTINATION_LAT],
				[DESTINATION_LON, DESTINATION_LAT + 0.01],
			] as [number, number][],
		},
		durationSeconds: 300,
		distanceMeters: 1100,
		steps: [] as RouteStep[] | null,
		profile: 'pedestrian' as const,
		activeZoneIds: [],
		computedAt: new Date().toISOString(),
		createdAt: new Date().toISOString(),
		...overrides,
	}
}

// A zone-shaped polygon around the destination coordinate, big enough
// that `DESTINATION_LAT`/`DESTINATION_LON` sits inside it (tests don't assert
// on the exact polygon shape, only on this fixture's own top-level fields).
export function zoneFixture(overrides: Partial<{ id: string; status: 'actif' | 'levé' }> = {}) {
	return {
		id: 'zone-1',
		operationId: OPERATION_ID,
		name: 'Zone interdite',
		type: 'interdite' as const,
		zoneTypeId: 'zone-type-1',
		status: 'actif' as const,
		geometry: {
			type: 'Polygon' as const,
			coordinates: [
				[
					[DESTINATION_LON - 1, DESTINATION_LAT - 1],
					[DESTINATION_LON + 1, DESTINATION_LAT - 1],
					[DESTINATION_LON + 1, DESTINATION_LAT + 1],
					[DESTINATION_LON - 1, DESTINATION_LAT + 1],
					[DESTINATION_LON - 1, DESTINATION_LAT - 1],
				] as [number, number][],
			],
		},
		createdAt: new Date().toISOString(),
		updatedAt: new Date().toISOString(),
		...overrides,
	}
}

export function zoneTypeFixture() {
	return {
		id: 'zone-type-1',
		operationId: OPERATION_ID,
		name: 'Zone rouge',
		strokeColor: '#dc2626',
		strokeStyle: 'solid' as const,
		strokeWidth: 2,
		fillColor: '#fecaca',
		createdAt: new Date().toISOString(),
		updatedAt: new Date().toISOString(),
	}
}

export const mockCreatePoiFn = jest.fn(() => Promise.resolve(poiFixture()))
const mockUpdatePoiFn = jest.fn(() => Promise.resolve(poiFixture()))
export const mockDeletePoiFn = jest.fn(() => Promise.resolve())
// « Naviguer »; Sent by the outbox, answered with the Dépêche it made.
export const mockAdvanceTourFn = jest.fn((input: { id?: string }) =>
	Promise.resolve({ id: input.id }),
)
export const mockAddStopFn = jest.fn(async (_input: { poiId: string }) => ({ id: 'stop-new' }))
export const mockRemoveStopFn = jest.fn(async (_input: { id: string }) => ({ id: 'stop-new' }))
export const mockUnassignFn = jest.fn((_input: unknown) => Promise.resolve())

// Every mutable piece of mock server state the trpc mock below reads,
// grouped into one object rather than individual `let` bindings: a split
// test file importing this harness can only mutate a *property* of an
// imported binding, never reassign the binding itself (`import { mockPois }`
// then `mockPois = x` is invalid ES module syntax) — `mockData.pois = x` has
// no such restriction. `appActive` joins the group for the same reason (the
// old bare `let mockAppActive`, now `mockData.appActive`).
export const mockData: {
	pois: ReturnType<typeof poiFixture>[]
	poiTypes: ReturnType<typeof poiTypeFixture>[]
	destination: ReturnType<typeof destinationFixture> | null
	targetDestination: unknown // poiAssignment.myCurrentTargetAsset
	moyens: {
		assetId: string
		assetName: string
		icon: string
		color: string
		lat: number
		lon: number
		// z.date() serialises to an ISO string without a superjson transformer.
		lastCapturedAt?: string
	}[]
	// The org roster (assignment.listMyOrganizationRoster), crossed by assetId
	// for the tapped Moyen's crew + status.
	roster: {
		assetId: string
		userName: string
		statusLabel: string | null
		statusColor: string
		statusCode: string | null
	}[]
	poiAssignmentRoutes: ReturnType<typeof routeFixture>[]
	zones: ReturnType<typeof zoneFixture>[]
	zoneTypes: ReturnType<typeof zoneTypeFixture>[]
	activeDispatches: { poiId: string }[]
	// Creation and self-assign gating; ADMIN by default (an open door).
	myRole: 'ADMIN' | 'EDITOR' | 'MEMBER' | 'ACTEUR' | 'OBSERVER' | null
	// Each field optional: a test sets only the flag its own scenario cares about.
	operation: {
		fieldPoiCreationEnabled?: boolean
		fieldPoiSelfAssignmentEnabled?: boolean
		name?: string
		// The Périmètre the offline map reads; undefined in every test that
		// doesn't care (read as `null` by MapScreen's own `operation?.perimeter ?? null`).
		perimeter?: { west: number; south: number; east: number; north: number } | null
	}
	myCurrentAssignment: { assetId: string } | null
	// `tour.list` (every Moyen's Tournée); empty by default, so « Ta tournée » is hidden.
	tours: { assetId: string; head: unknown; stops: unknown[] }[]
	appActive: boolean
} = {
	pois: [poiFixture()],
	poiTypes: [poiTypeFixture()],
	destination: null,
	targetDestination: null,
	moyens: [],
	roster: [],
	poiAssignmentRoutes: [],
	zones: [],
	zoneTypes: [],
	activeDispatches: [],
	myRole: 'ADMIN',
	operation: { fieldPoiCreationEnabled: true, fieldPoiSelfAssignmentEnabled: true },
	myCurrentAssignment: { assetId: 'asset-mine' },
	tours: [],
	appActive: true,
}

// Same hoisting constraint/rationale as AssetScreen.test.tsx's mock: only
// `mock`-prefixed outer bindings are visible inside the factory.
jest.mock('../lib/trpc', () => {
	function fakeQuery<T>(key: string, data: () => T) {
		return (_input?: unknown, _opts?: unknown) => {
			const value = data()
			return { queryKey: [key], queryFn: () => Promise.resolve(value), initialData: value }
		}
	}
	return {
		// The POI outbox sends through the vanilla client (`.mutate()`), not the
		// React Query wrapper: a queued creation goes out from a drain loop that has no
		// component around it.
		useTRPCClient: () => ({
			poi: { create: { mutate: jest.fn(async () => ({ id: 'created-poi' })) } },
			tour: { advance: { mutate: mockAdvanceTourFn } },
		}),
		useTRPC: () => ({
			poi: {
				list: {
					queryOptions: fakeQuery('pois', () => mockData.pois),
					// Read by useFieldOutbox's own `invalidateForEntry` once a queued
					// poi-create entry drains successfully.
					queryKey: (input: unknown) => ['pois', input],
				},
				// Forwards MapScreen's real `onSuccess`, which opens CreatePoiSheet (create-then-edit).
				create: { mutationOptions: (opts: object) => ({ mutationFn: mockCreatePoiFn, ...opts }) },
				update: { mutationOptions: (opts: object) => ({ mutationFn: mockUpdatePoiFn, ...opts }) },
				delete: { mutationOptions: (opts: object) => ({ mutationFn: mockDeletePoiFn, ...opts }) },
			},
			poiType: { list: { queryOptions: fakeQuery('poiTypes', () => mockData.poiTypes) } },
			operation: { get: { queryOptions: fakeQuery('operation', () => mockData.operation) } },
			operationMember: { myRole: { queryOptions: fakeQuery('myRole', () => mockData.myRole) } },
			assignment: {
				myCurrent: { queryOptions: fakeQuery('myAssignment', () => mockData.myCurrentAssignment) },
				listMyOrganizationRoster: { queryOptions: fakeQuery('roster', () => mockData.roster) },
			},
			poiAssignment: {
				listActive: {
					queryOptions: fakeQuery('activeDispatches', () => mockData.activeDispatches),
				},
				myCurrent: {
					queryOptions: fakeQuery('destination', () => mockData.destination),
					queryKey: () => ['destination'], // A queued « Naviguer » refreshes it
				},
				myCurrentTargetAsset: {
					queryOptions: fakeQuery('target', () => mockData.targetDestination),
				},
				listRoutes: {
					queryOptions: fakeQuery('routes', () => mockData.poiAssignmentRoutes),
					queryKey: () => ['routes'],
				},
				acknowledge: { mutationOptions: () => ({ mutationFn: () => Promise.resolve() }) },
				markArrived: { mutationOptions: () => ({ mutationFn: () => Promise.resolve() }) },
				unassign: { mutationOptions: (opts: object) => ({ mutationFn: mockUnassignFn, ...opts }) },
			},
			// « Ta tournée »: the live Tournées, and the four crew gestures.
			tour: {
				list: { queryOptions: fakeQuery('tours', () => mockData.tours), queryKey: () => ['tours'] },
				advance: {
					mutationOptions: (opts: object) => ({ mutationFn: mockAdvanceTourFn, ...opts }),
				},
				addStop: { mutationOptions: (o: object) => ({ mutationFn: mockAddStopFn, ...o }) },
				removeStop: { mutationOptions: (o: object) => ({ mutationFn: mockRemoveStopFn, ...o }) },
				reorder: { mutationOptions: () => ({ mutationFn: () => Promise.resolve() }) },
			},
			position: {
				listMyOrganizationCurrentAssets: {
					queryOptions: fakeQuery('moyens', () => mockData.moyens),
				},
			},
			zone: {
				list: { queryOptions: fakeQuery('zones', () => mockData.zones) },
			},
			zoneType: {
				list: { queryOptions: fakeQuery('zoneTypes', () => mockData.zoneTypes) },
			},
			// The map search bar's geocoder; disabled until the user types, so an
			// empty result is all it ever needs here.
			geocode: {
				search: { queryOptions: fakeQuery('geocode', () => []) },
			},
		}),
	}
})

export const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

// The outbox moved up to MainTabs in the real app (one shared drain
// loop for every screen that writes, see MapScreen's own `outbox` prop comment); this
// screen no longer calls `useFieldOutbox()` itself. This harness stands in for MainTabs
// so MapScreen's own POI-outbox tests (queued/failed/cancelled creations) keep exercising
// the real hook — same trpc/AsyncStorage mocks already wired above.
function MapScreenWithOutbox(props: {
	operationId: string
	lastReading: LocationReading | null
	isPaused: boolean
	locatedAsset: { id: string; name: string; crewUserIds: string[] } | null
	locatedPoi: { id: string; lat: number; lon: number } | null
}) {
	const outbox = useFieldOutbox()
	return createElement(MapScreen, { ...props, outbox })
}

export function tree(
	queryClient: QueryClient,
	lastReading: LocationReading | null,
	locatedAsset: { id: string; name: string; crewUserIds: string[] } | null = null,
	locatedPoi: { id: string; lat: number; lon: number } | null = null,
	isPaused = false,
) {
	return createElement(
		I18nextProvider,
		{ i18n },
		createElement(
			QueryClientProvider,
			{ client: queryClient },
			createElement(MapScreenWithOutbox, {
				operationId: OPERATION_ID,
				lastReading,
				isPaused,
				locatedAsset,
				locatedPoi,
			}),
		),
	)
}

let activeRenderer: TestRenderer.ReactTestRenderer | null = null
let activeQueryClient: QueryClient | null = null

afterEach(async () => {
	if (activeRenderer) {
		await act(() => {
			activeRenderer?.unmount()
		})
	}
	activeQueryClient?.clear()
	activeRenderer = null
	activeQueryClient = null
})

export async function renderMapScreen(
	lastReading: LocationReading | null,
	locatedAsset: { id: string; name: string; crewUserIds: string[] } | null = null,
	locatedPoi: { id: string; lat: number; lon: number } | null = null,
	isPaused = false,
) {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { gcTime: 0, retry: false }, mutations: { gcTime: 0 } },
	})
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(
			tree(queryClient, lastReading, locatedAsset, locatedPoi, isPaused),
		)
	})
	activeRenderer = renderer
	activeQueryClient = queryClient
	return { renderer, queryClient }
}

// The whole map screen in a given theme.
export async function renderMapScreenIn(scheme: ColorScheme, lastReading: LocationReading | null) {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { gcTime: 0, retry: false }, mutations: { gcTime: 0 } },
	})
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(
			<ThemeProvider scheme={scheme}>{tree(queryClient, lastReading)}</ThemeProvider>,
		)
	})
	activeRenderer = renderer
	activeQueryClient = queryClient
	return { renderer, queryClient }
}

export const mockedStorage = AsyncStorage as unknown as {
	getItem: jest.Mock
	setItem: jest.Mock
	__clear: () => void
}

beforeEach(() => {
	jest.clearAllMocks()
	mockGetOperationPack.mockImplementation(() => Promise.resolve())
	mockData.appActive = true
	mockData.pois = [poiFixture()]
	mockData.poiTypes = [poiTypeFixture()]
	mockData.destination = null
	mockData.targetDestination = null
	mockData.moyens = []
	mockData.roster = []
	mockData.poiAssignmentRoutes = []
	mockData.zones = []
	mockData.zoneTypes = []
	mockData.activeDispatches = []
	mockData.myRole = 'ADMIN'
	mockData.operation = { fieldPoiCreationEnabled: true, fieldPoiSelfAssignmentEnabled: true }
	mockData.myCurrentAssignment = { assetId: 'asset-mine' }
	mockData.tours = []
	mockedStorage.__clear()
})
