import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { ScrollView, TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { AssignmentCard } from '../components/AssignmentCard'
import { MissionBanner } from '../components/MissionBanner'
import { Text } from '../components/Text'
import type { FieldOutboxApi, SubmitOutcome } from '../hooks/useFieldOutbox'
import type { LocationReading } from '../lib/location/types'
import type { OutboxEntry } from '../lib/poi-outbox'
import type { ColorScheme } from '../theme'
import { lightOnlyColors, paintsDarkSurface, withScheme } from '../theme/dark-render.test-harness'
import { AssetScreen } from './AssetScreen'

// Flattens a TestInstance's rendered text (recursing through nested
// <Text> children) so assertions can check content/ordering without coupling
// to exact style-prop lookups.
function flattenInstanceText(node: TestRenderer.ReactTestInstance | string): string {
	if (typeof node === 'string') return node
	return node.children.map(flattenInstanceText).join('')
}

// The one Moi card: the Moyen, its crew, its status, « Changer de Moyen ».
function meCard(renderer: TestRenderer.ReactTestRenderer) {
	return renderer.root.findByType(AssignmentCard)
}

// The status block is the button; its spoken label ends with « Changer ».
async function openStatusDrawer(renderer: TestRenderer.ReactTestRenderer) {
	const changeButton = renderer.root
		.findAllByType(TouchableOpacity)
		.find((node) => String(node.props.accessibilityLabel ?? '').endsWith('Changer'))
	expect(changeButton).toBeDefined()
	await act(async () => {
		changeButton?.props.onPress()
	})
}

// CI timed out at the default 5000ms on the *first* test only: one-time cold transform of
// this dependency-heavy file (PoiDestinationSheet → icons → lucide, tanstack query, i18n),
// not a per-test race. More headroom rather than chasing a race that isn't there.
jest.setTimeout(30_000)

// Out of scope for this file — neither sheet's own rendering matters to what's
// tested here (same "hide out-of-scope children" convention as
// LoginScreen.test.tsx's ServerPickerModal mock). Both are always mounted
// regardless of their `visible` prop, so their hooks would otherwise need their
// own trpc surface mocked out too.
jest.mock('../components/ChangeAssetSheet', () => ({ ChangeAssetSheet: () => null }))
jest.mock('../components/PoiDestinationSheet', () => ({ PoiDestinationSheet: () => null }))
// Out of scope too — the roster has TeamRoster.test.tsx, and the Tournée's next point
// MeTourNext.test.tsx; here they'd need their own trpc mocking for nothing.
jest.mock('../components/TeamRoster', () => ({ TeamRoster: () => null }))
jest.mock('../hooks/useMeTourNext', () => ({ useMeTourNext: () => null }))

// The empty (no-assignment) state below now renders AccountInfoCard/
// DiagnosticsSection, which pull in the transistorsoft native SDK
// (react-native-background-geolocation, unmockable without linking) purely by
// being imported — this file never touched `../lib/location` before, so
// every existing test in this suite would otherwise fail to even load the
// module, the new empty-state test included. Same stub shape as
// ProfileScreen.test.tsx's own mock of this module.
jest.mock('../lib/location', () => ({
	locationProvider: {
		requestPermission: jest.fn(),
		start: jest.fn(),
		stop: jest.fn(),
		getCurrentLocation: jest.fn(),
		diagnostics: undefined,
		batteryOptimization: undefined,
	},
}))
jest.mock('../lib/location/debug-log', () => ({ getFieldDebugLog: jest.fn(async () => '') }))
// `useServerProfile()` throws outside a `<ServerProfileProvider>` (by design — see its own
// comment) and this file's tree never wraps one, same as every other screen test that
// doesn't specifically exercise the server profile. `requireActual` for everything else
// (`shouldShowServerPicker`, and `canUseServerSelection`/`OFFGRID_LABEL` that
// ServerPickerModal reads at every render regardless of its own `visible` prop, now
// mounted unconditionally by DiagnosticsSection): a bare object mock missing them throws
// the moment the empty-state tree renders. Same precedent as ProfileScreen.test.tsx's own
// mock of this module.
jest.mock('../lib/server-profile', () => {
	const actual = jest.requireActual('../lib/server-profile')
	return {
		...actual,
		useServerProfile: () => ({
			profile: {
				id: 'local',
				label: 'Local',
				apiUrl: 'http://localhost:3002',
				requestOrigin: 'http://localhost:5173',
				mapStyleUrl: 'https://tiles.openfreemap.org/styles/liberty',
			},
			availableProfiles: [],
			offgridAddress: '',
			localAddress: '',
			setProfile: jest.fn(),
		}),
	}
})
// Out of scope here — LanguagePicker's own behavior has its own test file (same
// precedent as ProfileScreen.test.tsx stubbing it for the same reason).
jest.mock('../components/LanguagePicker', () => ({ LanguagePicker: () => null }))

// AssetScreen's live updates now come from `useFieldRealtimeEvent`
// (registering against `FieldRealtimeProvider`'s context) instead of calling
// `useSubscription` directly. Rendered here with no surrounding Provider, same
// as every other screen test — the hook silently no-ops without one (its own
// comment), so there's nothing left to mock out for this file's own
// assertions to work.

// Status changes go through the shared outbox
// (`outbox.submit`) instead of a `trpc.asset.setMyStatus` mutation this screen
// owned directly. The "Je suis arrivé" auto-proximity effect
// (and its own outbox submit) now lives outside this screen entirely: see
// usePoiArrivalDetection.ts.
const mockOutboxSubmit = jest.fn(
	async (_entry: OutboxEntry): Promise<SubmitOutcome> => ({ kind: 'sent' }),
)
const mockOnPauseNow = jest.fn()
// A stable reference, same as the real `useFieldOutbox`'s own memoized return — a fresh
// object per render would re-run every effect that depends on the whole `outbox` object
// (the auto-arrival effect below).
const outbox: FieldOutboxApi = {
	entries: [],
	enqueue: jest.fn(async () => true),
	cancel: jest.fn(async () => true),
	dismiss: jest.fn(async () => {}),
	retry: jest.fn(async () => {}),
	drain: jest.fn(async () => {}),
	submit: mockOutboxSubmit,
	registerSending: jest.fn(async () => ({ accepted: true })),
	discardSending: jest.fn(async () => {}),
	retrySending: jest.fn(async () => {}),
}
const mockEnterWorkspace = jest.fn()

// Destination coordinates the "close" readings below sit on top of —
// haversineDistanceMeters(sameCoords, sameCoords) is 0, well within
// ARRIVAL_PROXIMITY_METERS (50m); the "far" reading is ~111km away (1° of
// latitude), nowhere near the threshold.
const DESTINATION_LAT = 45.75
const DESTINATION_LON = 4.85

function destinationFixture(
	overrides: Partial<{ acknowledgedAt: string | null; arrivedAt: string | null }> = {},
) {
	return {
		id: 'poi-assignment-1',
		operationId: 'op-1',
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

let mockCurrentDestination: ReturnType<typeof destinationFixture> | null = destinationFixture()
// Configurable so a test can put the caller's own Moyen at a specific current
// status (e.g. 'available', so 'unavailable' shows in the drawer's recommended section).
let mockAssignmentStatusId = 'status-1'
// `null` exercises the empty (no-assignment) state; every existing test in this
// file leaves it `true` (the default), which resolves the fixture object below unchanged.
let mockHasAssignment = true
// The Moi card's own team name (`assignment.myCurrent`
// already returns it — no roster lookup needed to know your own team).
let mockAssignmentTeamName: string | null = null
// AccountInfoCard (rendered only in the empty state) reads these.
const membershipFixture = {
	id: 'membership-1',
	role: 'MEMBER' as const,
	operation: { id: 'op-1', owningOrganizationId: 'org-1' },
}
const organizationFixture = { id: 'org-1', name: 'Secours du Val' }
// Empty by default (most existing tests in this file don't care about
// either); individual tests below override these to exercise the mode/crew
// summary and the status card's reordered title/legend/pills.
let mockRoster: { assetId: string; userId: string; userName: string }[] = []
let mockStatuses: {
	id: string
	label: string
	color: string
	code?: string | null
	isReserved?: boolean
}[] = []
// Empty by default (existing tests in this file never render a
// MissionBanner, which requires a matching poiType to resolve
// `destinationPoiType`); the mission-banner describe block below sets this.
let mockPoiTypes: { id: string; name: string; icon: string; color: string }[] = []
// Gates the "Changer de Moyen" row alongside the role floor
// (`myRole` below, fixed to MEMBER in this file) — defaults on.
let mockSelfServiceAssetChangeEnabled = true

// jest's mock-factory hoisting only allows referencing outer variables
// prefixed with `mock` (case-insensitive) — `fakeQuery` is declared inside
// the factory itself for the same reason, rather than closed over from
// module scope.
//
// `initialData` is the key piece: it makes `useQuery` return data
// *synchronously* on the very first render, rather than starting `pending`
// and resolving only after the queryFn's promise settles. Waiting for that
// promise (via a fixed number of flushed microtask/macrotask ticks) is
// exactly what made this file flaky — react-query's own notifyManager
// batches its notifications, so how many ticks are actually needed varies
// with the machine, and no fixed budget survived both a fast local run and
// a slower/differently-scheduled CI run. Synchronous data sidesteps the
// question entirely: nothing to wait for, nothing to get wrong.
jest.mock('../lib/trpc', () => {
	function fakeQuery<T>(key: string, data: () => T) {
		return () => {
			const value = data()
			return { queryKey: [key], queryFn: () => Promise.resolve(value), initialData: value }
		}
	}
	return {
		useTRPC: () => ({
			assignment: {
				myCurrent: {
					queryOptions: fakeQuery('assignment', () =>
						mockHasAssignment
							? {
									id: 'assignment-1',
									userId: 'user-1',
									assetId: 'asset-1',
									assetName: 'Ambulance 1',
									assetTypeName: 'Ambulance',
									assetTypeProfile: 'vehicle',
									assetTypeIcon: 'Ambulance',
									assetStatusId: mockAssignmentStatusId,
									teamId: mockAssignmentTeamName ? 'team-1' : null,
									teamName: mockAssignmentTeamName,
								}
							: null,
					),
				},
				// pull-to-refresh also invalidates the roster's own query
				// directly, and AssetScreen now also reads it itself for the
				// caller's own crew names — TeamRoster itself is still mocked out
				// below, this file never renders a real one.
				listMyOrganizationRoster: {
					queryOptions: fakeQuery('roster', () => mockRoster),
					queryKey: () => ['roster'],
				},
			},
			assetStatus: {
				list: {
					queryOptions: fakeQuery('statuses', () => mockStatuses),
					queryKey: () => ['statuses'],
				},
			},
			// canUnassign's role check; PoiDestinationSheet itself is
			// mocked out below (`() => null`), so this only needs to not crash the
			// query, not model any particular role's behavior.
			// `listMine` also backs AccountInfoCard, rendered only in the
			// empty (no-assignment) state.
			operationMember: {
				myRole: { queryOptions: fakeQuery('myRole', () => 'MEMBER' as const) },
				listMine: { queryOptions: fakeQuery('listMine', () => [membershipFixture]) },
			},
			organization: {
				get: { queryOptions: fakeQuery('organization', () => organizationFixture) },
			},
			poiAssignment: {
				myCurrent: { queryOptions: fakeQuery('destination', () => mockCurrentDestination) },
				myCurrentTargetAsset: { queryOptions: fakeQuery('target', () => null) },
				listRoutes: {
					queryOptions: fakeQuery('routes', () => []),
					queryKey: () => ['routes'],
				},
			},
			poiType: { list: { queryOptions: fakeQuery('poiTypes', () => mockPoiTypes) } },
			operation: {
				get: {
					queryOptions: fakeQuery('operation', () => ({
						selfServiceAssetChangeEnabled: mockSelfServiceAssetChangeEnabled,
					})),
				},
				enterWorkspace: {
					mutationOptions: () => ({
						mutationFn: (input: unknown) => {
							mockEnterWorkspace(input)
							return Promise.resolve()
						},
					}),
				},
			},
		}),
	}
})

function readingFixture(overrides: Partial<LocationReading> = {}): LocationReading {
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

const closeReading = readingFixture()

const baseProps = {
	operationId: 'op-1',
	onViewRoute: jest.fn(),
	onLocateAsset: jest.fn(),
	onLocatePoi: jest.fn(),
	outbox,
	onPauseNow: mockOnPauseNow,
}

const i18n = createI18nInstance('fr')

// createI18nInstance() fires `instance.init()` without awaiting it (by
// design — see packages/i18n/src/index.ts), and i18next's init resolves via
// a promise even with synchronous `resources` and no backend plugin. With
// react-i18next's default `useSuspense: true`, the very first render against
// a not-yet-initialized instance suspends — invisible whenever the gap
// between module evaluation and that first render happens to outlast
// init's own microtask, which was true locally every time but not
// reliably true on CI's differently-scheduled runner. Waiting for
// `initialized` up front removes that race instead of hoping the gap is
// wide enough.
beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

function tree(
	queryClient: QueryClient,
	lastReading: LocationReading | null,
	// Lets a test supply its own overrides; every existing caller keeps the
	// shared fixture.
	overrides: Partial<typeof baseProps> = {},
) {
	return createElement(
		I18nextProvider,
		{ i18n },
		createElement(
			QueryClientProvider,
			{ client: queryClient },
			createElement(AssetScreen, {
				...baseProps,
				lastReading,
				...overrides,
			}),
		),
	)
}

// AssetScreen polls several queries (destinationQuery among them) via a real
// 15s `refetchInterval`. Unmounting between tests lets react-query's
// observers unsubscribe and clear that interval, so it never outlives the test
// file regardless of machine speed.
let activeRenderer: TestRenderer.ReactTestRenderer | null = null
let activeQueryClient: QueryClient | null = null

afterEach(async () => {
	if (activeRenderer) {
		// `act()`'s return value must be awaited even for a synchronous
		// callback — otherwise its internal scope isn't guaranteed closed
		// before the next `act()` call starts, which is exactly what caused
		// "overlapping act() calls" on CI's different microtask scheduling
		// (see the same note on renderAssetScreen below).
		await act(() => {
			activeRenderer?.unmount()
		})
	}
	activeQueryClient?.clear()
	activeRenderer = null
	activeQueryClient = null
})

// `initialData` above means there's no query promise to wait for, and
// `act()`'s synchronous form already flushes both state updates and passive
// effects (including this screen's own `enterWorkspace` effect) before
// returning — so by the time the synchronous act() below resolves, any effect
// that fires on mount has already run and called `outbox.submit(...)` or
// `enterWorkspace.mutate(...)`. What's *not* synchronous is the call itself:
// it's fire-and-forget from the effect's point of view (`void
// outbox.submit(...)`), dispatching the actual call (where the mock fn
// lives) on a later microtask rather than inline in the same call stack. One
// flushed tick after the render is enough to let that dispatch run — no
// query-resolution guessing needed anymore, just this one well-understood
// async hop.
async function flushMutationDispatch() {
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 0))
	})
}

async function renderAssetScreen(
	lastReading: LocationReading | null,
	overrides: Partial<typeof baseProps> = {},
	scheme?: ColorScheme,
) {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { gcTime: 0, retry: false }, mutations: { gcTime: 0 } },
	})
	let renderer!: TestRenderer.ReactTestRenderer
	// Even a synchronous `act()` callback returns a thenable that must be
	// awaited — skipping that (as an earlier version of this file did) left
	// its scope not-yet-closed by the time flushMutationDispatch's own
	// act() call started right after, which is what produced "overlapping
	// act() calls" specifically on CI's different microtask scheduling
	// (never reproduced locally, since the race is timing-dependent).
	await act(() => {
		renderer = TestRenderer.create(withScheme(scheme, tree(queryClient, lastReading, overrides)))
	})
	await flushMutationDispatch()
	activeRenderer = renderer
	activeQueryClient = queryClient
	return { renderer, queryClient }
}

beforeEach(() => {
	jest.clearAllMocks()
	mockCurrentDestination = destinationFixture()
	mockRoster = []
	mockStatuses = []
	mockPoiTypes = []
	mockAssignmentStatusId = 'status-1'
	mockHasAssignment = true
	mockAssignmentTeamName = null
	mockSelfServiceAssetChangeEnabled = true
	mockOutboxSubmit.mockImplementation(async () => ({ kind: 'sent' as const }))
	// DiagnosticsSection's versions card hits GET /health directly (not tRPC), same
	// as ProfileScreen.test.tsx's own fixture. Only reached in the empty-state describe
	// block below, but stubbed globally so no test needs a real `fetch`.
	global.fetch = jest.fn().mockResolvedValue({
		json: () => Promise.resolve({ status: 'ok', sha: 'abc1234', builtAt: '2026-07-30T12:00:00Z' }),
	}) as unknown as typeof fetch
})

// The automatic-arrival effect this describe block used to cover
// moved out of AssetScreen entirely, to `usePoiArrivalDetection` (mounted by
// MainTabs so it runs regardless of which tab is active) — see that hook's own
// test file for its coverage.

// Same eyebrow/pill lifecycle as MapScreen's own MissionBanner
// (MapScreen.test.tsx's "MapScreen mission banner" describe), verified here
// too since AssetScreen wires the same computation independently.
describe('AssetScreen mission banner status', () => {
	beforeEach(() => {
		mockPoiTypes = [{ id: 'poi-type-1', name: 'Poste de secours', icon: 'Flag', color: '#dc2626' }]
	})

	it('shows the static "Destination" status before acceptance', async () => {
		mockCurrentDestination = destinationFixture()
		const { renderer } = await renderAssetScreen(null)

		const banner = renderer.root.findByType(MissionBanner)
		expect(banner.props.eyebrow).toBe(i18n.t('field.destination.title'))
	})

	// The acknowledgement is automatic, so no « Accepté » pill.
	it('shows the "En route" status once accepted, with no accepted pill', async () => {
		mockCurrentDestination = destinationFixture({ acknowledgedAt: new Date().toISOString() })
		const { renderer } = await renderAssetScreen(null)

		const banner = renderer.root.findByType(MissionBanner)
		expect(banner.props.eyebrow).toBe(i18n.t('field.destination.onTheWay'))
		expect(renderer.root.findAllByProps({ children: 'Accepté' })).toHaveLength(0)
	})

	it('shows the "Arrivé" status once arrived', async () => {
		mockCurrentDestination = destinationFixture({
			acknowledgedAt: new Date().toISOString(),
			arrivedAt: new Date().toISOString(),
		})
		const { renderer } = await renderAssetScreen(null)

		const banner = renderer.root.findByType(MissionBanner)
		expect(banner.props.eyebrow).toBe(i18n.t('field.destination.arrived'))
	})

	// Maquette 02: the destination card sits right under the Moi card, and the
	// status then goes without its description.
	it('sits under the Moi card, whose status then has no description', async () => {
		mockCurrentDestination = destinationFixture()
		mockStatuses = [{ id: 'status-1', label: 'En route', color: '#1d4ed8', code: 'en_route' }]
		const { renderer } = await renderAssetScreen(null)

		const fullText = flattenInstanceText(renderer.root)
		expect(fullText.indexOf('Poste de secours')).toBeGreaterThan(fullText.indexOf('En route'))
		expect(flattenInstanceText(meCard(renderer))).not.toContain(
			i18n.t('field.asset.status.descriptions.en_route'),
		)
	})
})

describe('AssetScreen pull-to-refresh', () => {
	it('offers a RefreshControl on the scroll view, initially not refreshing', async () => {
		const { renderer } = await renderAssetScreen(closeReading)

		const scrollView = renderer.root.findByType(ScrollView)
		expect(scrollView.props.refreshControl.props.refreshing).toBe(false)
	})

	it('invalidates the polled queries and returns to a non-refreshing state once done', async () => {
		const { renderer, queryClient } = await renderAssetScreen(closeReading)
		const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries')

		await act(async () => {
			await renderer.root.findByType(ScrollView).props.refreshControl.props.onRefresh()
		})

		// The exact set of queries AssetScreen (and the roster it embeds)
		// already poll every 15s: assignment, destination, asset statuses,
		// routes, and the roster. The former change-request query is no longer
		// in this set: the switch is immediate now, nothing left to poll.
		expect(invalidateSpy).toHaveBeenCalledTimes(5)
		expect(renderer.root.findByType(ScrollView).props.refreshControl.props.refreshing).toBe(false)
	})
})

// One card replaces « Votre affectation » and « Votre statut » (maquette 01–04).
describe('AssetScreen Moi card', () => {
	it('names the Moyen, then its Type alone when it has no Team, without the mode', async () => {
		const { renderer } = await renderAssetScreen(closeReading)

		const text = flattenInstanceText(meCard(renderer))
		expect(text).toContain('Ambulance 1')
		expect(text).toContain('Ambulance')
		expect(text).not.toContain('en véhicule')
		expect(text).not.toContain('Équipe')
	})

	it('writes « Type · Équipe », the Team name as is', async () => {
		mockAssignmentTeamName = 'Équipe 1'
		const { renderer } = await renderAssetScreen(closeReading)

		const text = flattenInstanceText(meCard(renderer))
		expect(text).toContain('Ambulance · Équipe 1')
		expect(text).not.toContain('Équipe Équipe 1')
	})

	it("draws the Type's icon in the status color", async () => {
		mockStatuses = [{ id: 'status-1', label: 'Disponible', color: '#15803d', code: 'available' }]
		const { renderer } = await renderAssetScreen(closeReading)

		const ring = renderer.root.findAll(
			(node) => node.props.size === 'large' && node.props.icon === 'Ambulance',
		)
		expect(ring[0]?.props.statusColor).toBe('#15803d')
	})

	// The crew and their photos: « Vous et Alex ».
	it("names the crew after « Vous » once other Users share the caller's own Moyen, leaving out other Assets' crews", async () => {
		mockRoster = [
			{ assetId: 'asset-1', userId: 'user-1', userName: 'Moi-Même' }, // the caller, must be excluded
			{ assetId: 'asset-1', userId: 'user-2', userName: 'Alex' },
			{ assetId: 'asset-other', userId: 'user-3', userName: 'Pas Mon Équipage' },
		]
		const { renderer } = await renderAssetScreen(closeReading)

		const text = flattenInstanceText(meCard(renderer))
		expect(text).toContain('Vous et Alex')
		expect(text).not.toContain('Moi-Même')
		expect(text).not.toContain('Pas Mon Équipage')
		expect(meCard(renderer).findAllByProps({ testID: 'crew-avatars' }).length).toBeGreaterThan(0)
	})

	it('has no crew line when the caller is alone on board', async () => {
		mockRoster = [{ assetId: 'asset-1', userId: 'user-1', userName: 'Moi-Même' }]
		const { renderer } = await renderAssetScreen(closeReading)

		expect(flattenInstanceText(meCard(renderer))).not.toContain('Vous')
		expect(meCard(renderer).findAllByProps({ testID: 'crew-avatars' })).toHaveLength(0)
	})

	it('shows the current status, its description and « Changer »', async () => {
		mockCurrentDestination = null
		mockStatuses = [{ id: 'status-1', label: 'Disponible', color: '#22c55e', code: 'available' }]
		const { renderer } = await renderAssetScreen(closeReading)

		const text = flattenInstanceText(meCard(renderer))
		expect(text).toContain('Disponible')
		expect(text).toContain('Vous pouvez recevoir une mission')
		expect(text).toContain('Changer')
	})

	it('offers « Changer de Moyen » as a row inside the card', async () => {
		const { renderer } = await renderAssetScreen(closeReading)

		const button = meCard(renderer)
			.findAllByType(TouchableOpacity)
			.find((node) => flattenInstanceText(node).includes('Changer de Moyen'))
		expect(button).toBeDefined()
	})

	// The row goes when the Operation toggle is off, leaving no empty space:
	// nothing is rendered in its place.
	it('leaves no row and no space when changing Moyen is not allowed', async () => {
		mockSelfServiceAssetChangeEnabled = false
		const { renderer } = await renderAssetScreen(closeReading)

		const card = meCard(renderer)
		const button = card
			.findAllByType(TouchableOpacity)
			.find((node) => flattenInstanceText(node).includes('Changer de Moyen'))
		expect(button).toBeUndefined()
		expect(flattenInstanceText(card)).not.toContain('Changer de Moyen')
	})

	// « Changer de Moyen » sits in a 52 px row, its label centered in height.
	it('centers « Changer de Moyen » in a row between 48 and 56 px high', async () => {
		const { renderer } = await renderAssetScreen(closeReading)

		const row = meCard(renderer)
			.findAllByType(TouchableOpacity)
			.find((node) => flattenInstanceText(node).includes('Changer de Moyen'))
		const style = Object.assign({}, ...[row?.props.style].flat(Number.POSITIVE_INFINITY))
		expect(style.minHeight).toBeGreaterThanOrEqual(48)
		expect(style.minHeight).toBeLessThanOrEqual(56)
		expect(style.alignItems).toBe('center')
		expect(style.paddingVertical ?? 0).toBe(0)
	})

	// Telemetry left this screen for the "Plus" tab's Transmission card.
	it('no longer shows the "Votre téléphone" card or a manual send button', async () => {
		const { renderer } = await renderAssetScreen(closeReading)

		const text = flattenInstanceText(renderer.root)
		expect(text).not.toContain('Votre téléphone')
		expect(text).not.toContain('Envoyer ma position maintenant')
	})
})

// Indisponible (maquette 03): the status block turns amber and carries the one
// « Reprendre » on Moi, in place of the PauseBanner.
describe('AssetScreen Indisponible', () => {
	beforeEach(() => {
		mockAssignmentStatusId = 'status-unavail'
		mockStatuses = [
			{ id: 'status-avail', label: 'Disponible', color: '#22c55e', code: 'available' },
			{ id: 'status-unavail', label: 'Indisponible', color: '#999', code: 'unavailable' },
		]
	})

	it('shows a single « Reprendre », which resumes via the ordinary status path', async () => {
		const { renderer } = await renderAssetScreen(closeReading)

		const texts = renderer.root.findAllByType(Text).map((node) => flattenInstanceText(node))
		expect(texts.filter((text) => text === 'Reprendre')).toHaveLength(1)
		expect(texts).toContain('La Coordo ne reçoit plus votre position.')

		const resume = renderer.root
			.findAllByType(TouchableOpacity)
			.find((node) => flattenInstanceText(node) === 'Reprendre')
		await act(async () => {
			resume?.props.onPress()
		})
		expect(mockOutboxSubmit).toHaveBeenCalledWith(
			expect.objectContaining({
				kind: 'asset-set-status',
				operationId: 'op-1',
				statusId: 'status-avail',
			}),
		)
	})

	it('shows no « Reprendre » while available', async () => {
		mockAssignmentStatusId = 'status-avail'
		const { renderer } = await renderAssetScreen(closeReading)

		const texts = renderer.root.findAllByType(Text).map((node) => flattenInstanceText(node))
		expect(texts).not.toContain('Reprendre')
	})
})

// The local Pause cut is a direct, one-shot side effect fired the
// moment "Indisponible" is requested, independent of the queued write's own outcome.
describe('AssetScreen Pause cuts locally', () => {
	it('calls onPauseNow immediately when "Indisponible" is picked from the status drawer', async () => {
		mockAssignmentStatusId = 'status-avail'
		mockStatuses = [
			{ id: 'status-avail', label: 'Disponible', color: '#22c55e', code: 'available' },
			{ id: 'status-unavail', label: 'Indisponible', color: '#999', code: 'unavailable' },
		]
		const { renderer } = await renderAssetScreen(closeReading)

		await openStatusDrawer(renderer)
		const unavailableItem = renderer.root.findByProps({ accessibilityLabel: 'Indisponible' })
		await act(async () => {
			unavailableItem.props.onPress()
		})

		expect(mockOnPauseNow).toHaveBeenCalledTimes(1)
		expect(mockOutboxSubmit).toHaveBeenCalledWith(
			expect.objectContaining({
				kind: 'asset-set-status',
				operationId: 'op-1',
				statusId: 'status-unavail',
			}),
		)
	})

	it('does not call onPauseNow for a status change that is not "Indisponible"', async () => {
		mockAssignmentStatusId = 'status-active'
		mockStatuses = [
			{ id: 'status-active', label: 'Actif', color: '#0f0', code: 'active' },
			{ id: 'status-avail', label: 'Disponible', color: '#22c55e', code: 'available' },
		]
		const { renderer } = await renderAssetScreen(closeReading)

		await openStatusDrawer(renderer)
		const availableItem = renderer.root.findByProps({ accessibilityLabel: 'Disponible' })
		await act(async () => {
			availableItem.props.onPress()
		})

		expect(mockOnPauseNow).not.toHaveBeenCalled()
		expect(mockOutboxSubmit).toHaveBeenCalledWith(
			expect.objectContaining({ kind: 'asset-set-status', statusId: 'status-avail' }),
		)
	})
})

// Same bug as the one fixed for messages: `outcome.accepted === false` means the
// outbox refused the write at the door (full), not an ordinary queued send. Before this
// ticket, both cases showed the same "en attente d'envoi" success toast.
describe('AssetScreen status change — outbox full', () => {
	it('shows an explicit refusal, not the ordinary queued toast, when the outbox is full', async () => {
		mockAssignmentStatusId = 'status-avail'
		mockStatuses = [
			{ id: 'status-avail', label: 'Disponible', color: '#22c55e', code: 'available' },
			{ id: 'status-active', label: 'Actif', color: '#0f0', code: 'active' },
		]
		mockOutboxSubmit.mockImplementation(async () => ({ kind: 'queued' as const, accepted: false }))
		const { renderer } = await renderAssetScreen(closeReading)

		await openStatusDrawer(renderer)
		const activeItem = renderer.root.findByProps({ accessibilityLabel: 'Actif' })
		await act(async () => {
			activeItem.props.onPress()
		})

		const toastHost = renderer.root.findByProps({ testID: 'toast-host' })
		expect(flattenInstanceText(toastHost)).toBe('File d’attente pleine : non mis en attente')
	})

	it('shows the ordinary queued toast when the outbox accepts the write', async () => {
		mockAssignmentStatusId = 'status-avail'
		mockStatuses = [
			{ id: 'status-avail', label: 'Disponible', color: '#22c55e', code: 'available' },
			{ id: 'status-active', label: 'Actif', color: '#0f0', code: 'active' },
		]
		mockOutboxSubmit.mockImplementation(async () => ({ kind: 'queued' as const, accepted: true }))
		const { renderer } = await renderAssetScreen(closeReading)

		await openStatusDrawer(renderer)
		const activeItem = renderer.root.findByProps({ accessibilityLabel: 'Actif' })
		await act(async () => {
			activeItem.props.onPress()
		})

		const toastHost = renderer.root.findByProps({ testID: 'toast-host' })
		expect(flattenInstanceText(toastHost)).toBe('Sera envoyé au retour du réseau')
	})
})

describe('AssetScreen empty state — no Moyen assigned', () => {
	it('keeps the diagnostic export and account sections reachable, under « Votre affectation »', async () => {
		mockHasAssignment = false
		const { renderer } = await renderAssetScreen(null)

		const texts = renderer.root.findAllByType(Text).map((node) => flattenInstanceText(node))
		// NoAssetMeCard (NoAssetPrompts.test.tsx); no provider here, so no button.
		expect(texts).toContain('Aucun Moyen affecté.')

		// AccountInfoCard: organization/role/server stay visible without an assignment.
		expect(texts).toContain('Secours du Val')

		// DiagnosticsSection: mounted (its body only *visually* collapses via
		// `display: none`, same as ProfileScreen's own default — see CollapsibleSection),
		// so the log export button the ticket cares about is present in the tree.
		const diagnosticsSection = renderer.root.findByProps({ testID: 'asset-empty-diagnostics' })
		expect(diagnosticsSection).toBeTruthy()
		expect(texts).toContain('Exporter les logs de diagnostic')
		expect(texts).toContain('Exporter les journaux de position')
	})

	it('does not render the account/diagnostics sections once a Moyen is assigned', async () => {
		mockHasAssignment = true
		const { renderer } = await renderAssetScreen(null)

		expect(() => renderer.root.findByProps({ testID: 'asset-empty-diagnostics' })).toThrow()
	})
})

describe('AssetScreen, dark theme', () => {
	it('paints the Moi tab only in dark colors, paused and with a destination', async () => {
		mockPoiTypes = [{ id: 'poi-type-1', name: 'Poste de secours', icon: 'Flag', color: '#dc2626' }]
		mockStatuses = [
			{ id: 'status-1', label: 'Indisponible', color: '#f59e0b', code: 'unavailable' },
		]
		mockAssignmentTeamName = 'Lyon 3'
		const { renderer } = await renderAssetScreen(null, {}, 'dark')
		const texts = renderer.root.findAllByType(Text).map((node) => flattenInstanceText(node))
		expect(texts).toContain('Reprendre')
		expect(renderer.root.findAllByType(MissionBanner)).toHaveLength(1)
		expect(lightOnlyColors(renderer.root)).toEqual([])
		expect(paintsDarkSurface(renderer.root)).toBe(true)
	})
})
