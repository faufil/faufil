import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { I18nextProvider } from 'react-i18next'
import { ScrollView, Text, TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { ColorScheme } from '../theme'
import { lightOnlyColors, paintsDarkSurface, withScheme } from '../theme/dark-render.test-harness'
import { OperationPickerScreen } from './OperationPickerScreen'

jest.mock(
	'react-native-safe-area-context',
	() => require('react-native-safe-area-context/jest/mock').default,
)

const mockSignOut = jest.fn()
jest.mock('../hooks/useFieldSession', () => ({
	useFieldSession: () => ({
		session: { user: { name: 'Jamie Field' } },
		source: 'live',
		isPending: false,
	}),
}))
jest.mock('../lib/auth-client', () => ({
	signOut: (...args: unknown[]) => mockSignOut(...args),
	getAuthToken: () => null,
}))

// The screen logs out via useSignOut (which deregisters the push device first,
// covered by sign-out.test.ts): stub the hook and assert the button invokes it.
const mockDoSignOut = jest.fn()
jest.mock('../hooks/useSignOut', () => ({ useSignOut: () => mockDoSignOut }))

// 2h15min before "now" — comfortably stable across a test run (the assertion
// only cares about hours/minutes, not seconds), and well clear of the
// hour/day boundaries formatElapsedSince switches units at.
const activeOperationActivatedAt = new Date(Date.now() - (2 * 60 + 15) * 60_000).toISOString()

const listMineFixture = [
	{
		id: 'membership-active',
		role: 'MEMBER',
		operation: {
			id: 'op-active',
			name: 'Pride Lyon',
			status: 'ACTIVE',
			activatedAt: activeOperationActivatedAt,
			organizations: [
				{ id: 'org-1', name: 'Secours du Val', tag: 'SV', logoUrl: null, isOwner: true },
			],
			assetCount: 3,
			memberCount: 5,
		},
	},
	{
		id: 'membership-preparing',
		role: 'MEMBER',
		operation: {
			id: 'op-preparing',
			name: 'Marathon Paris',
			status: 'PREPARING',
			activatedAt: null,
			organizations: [
				{ id: 'org-2', name: 'Brigade des Cimes', tag: 'BC', logoUrl: null, isOwner: true },
			],
			assetCount: 0,
			memberCount: 1,
		},
	},
]

let mockListMineData: typeof listMineFixture = listMineFixture
// `undefined` (rather than the fixture) makes the query start
// genuinely pending instead of immediately "success", the only way the offline
// scenarios below actually exercise `resolveQueryLoadState`'s `paused` branch.
let mockListMineInitialData: typeof listMineFixture | undefined = listMineFixture
// The locally-tracked Operation (lib/active-operation.ts), null by
// default (nothing tracked on this device yet).
let mockActiveOperationId: string | null = null
let mockActiveOperationName: string | null = null

jest.mock('../lib/active-operation', () => ({
	loadActiveOperationId: () => Promise.resolve(mockActiveOperationId),
	loadActiveOperationName: () => Promise.resolve(mockActiveOperationName),
}))

// The device-local facts the transmission badge now reads, alongside
// `assignment.myCurrent`/`assetStatus.list` below. Each defaults to "resolves
// immediately with a value that can't accidentally read as transmitting" (SDK running
// but nothing ever retained, native queue empty), so tests that don't care about the
// badge aren't affected.
let mockIsTrackingResult: Promise<boolean> = Promise.resolve(true)
let mockPendingRecordCountResult: Promise<number> = Promise.resolve(0)
jest.mock('../lib/location', () => ({
	locationProvider: {
		isTracking: () => mockIsTrackingResult,
		getPendingRecordCount: () => mockPendingRecordCountResult,
	},
}))

let mockLastReportedAtResult: Promise<Date | null> = Promise.resolve(null)
jest.mock('../lib/last-report', () => ({
	loadLastReportedAt: () => mockLastReportedAtResult,
}))

// Pending Operation/Organization Invitations render inside this
// screen via `PendingInvitationsSection` (extracted to its own module and its own
// test file, PendingInvitationsSection.test.tsx, to keep file sizes down). What
// stays here is screen-level integration only: that accepting an Operation
// Invitation actually refreshes the Operation list below it, and that the section
// renders in the right place relative to the empty state. Everything else
// (ordering, kind colors, decline, offline-pending behavior) is covered there.
const invitationsFixture = [
	{ id: 'invitation-1', operationName: 'Trail des Cimes', role: 'MEMBER' },
]
let mockInvitationsData: typeof invitationsFixture = []
let mockInvitationsInitialData: typeof invitationsFixture = []
const mockAcceptInvitation = jest.fn(async (_input: { id: string }) => undefined)

const orgInvitationsFixture = [
	{ id: 'org-invitation-1', organizationName: 'Secours du Val', role: 'MEMBER' },
]
let mockOrgInvitationsData: typeof orgInvitationsFixture = []
let mockOrgInvitationsInitialData: typeof orgInvitationsFixture = []

// The tracked Operation's Assignment/status list, read by the badge below. `null`
// by default: "no Assignment" is the common case across every test that doesn't care
// about the badge (no active Operation is tracked at all in most of them).
let mockMyAssignmentData: { assetStatusId: string } | null = null
let mockActiveStatusesData: Array<{ id: string; code: string | null }> = []

// Captures the `(input, options)` the screen actually passes to
// `operationMember.listMine.queryOptions`, so the auto-refresh test below can assert
// on the real `refetchInterval` config rather than the polling itself (a live 15s
// timer has no place in a unit test — same call this file already avoids for
// AssetScreen/MapScreen's own polling queries).
const mockListMineQueryOptions = jest.fn()

jest.mock('../lib/trpc', () => ({
	useTRPC: () => ({
		operationMember: {
			listMine: {
				// `queryFn` reads `mockListMineData` live (not a captured local) so a
				// refetch after `invalidateQueries` (the invitation accept flow) picks up
				// whatever the mutation just changed it to, not a stale snapshot from
				// whichever render last called `queryOptions()`.
				queryOptions: (...args: unknown[]) => {
					mockListMineQueryOptions(...args)
					return {
						queryKey: ['listMine'],
						queryFn: () => Promise.resolve(mockListMineData),
						initialData: mockListMineInitialData,
					}
				},
				queryKey: () => ['listMine'],
			},
		},
		// The screen now resolves whether this device is transmitting, which
		// needs the active Operation's own assignment and status list. Both are disabled
		// unless an active Operation id was restored. Mutable so a describe block
		// below can exercise "no Assignment" vs. "assigned and available" vs. "paused".
		assignment: {
			myCurrent: {
				queryOptions: () => ({
					queryKey: ['myCurrent'],
					queryFn: () => Promise.resolve(mockMyAssignmentData),
					initialData: mockMyAssignmentData,
				}),
			},
		},
		assetStatus: {
			list: {
				queryOptions: () => ({
					queryKey: ['assetStatusList'],
					queryFn: () => Promise.resolve(mockActiveStatusesData),
					initialData: mockActiveStatusesData,
				}),
			},
		},
		// No server change: the same `operationInvitation`/
		// `organizationInvitation` procedures PendingInvitationsSection consumes.
		// `queryFn` reads the mutable vars live (not a captured local) so a refetch
		// after `invalidateQueries` (the accept flow below) picks up whatever the
		// mutation just changed it to, not a stale snapshot from whichever render
		// last called `queryOptions()`.
		operationInvitation: {
			listMine: {
				queryOptions: () => ({
					queryKey: ['invitationsListMine'],
					queryFn: () => Promise.resolve(mockInvitationsData),
					initialData: mockInvitationsInitialData,
				}),
				queryKey: () => ['invitationsListMine'],
			},
			accept: {
				mutationOptions: (opts?: Record<string, unknown>) => ({
					...(opts ?? {}),
					mutationFn: mockAcceptInvitation,
				}),
			},
			decline: {
				mutationOptions: (opts?: Record<string, unknown>) => ({
					...(opts ?? {}),
					mutationFn: jest.fn(),
				}),
			},
		},
		organizationInvitation: {
			listMine: {
				queryOptions: () => ({
					queryKey: ['orgInvitationsListMine'],
					queryFn: () => Promise.resolve(mockOrgInvitationsData),
					initialData: mockOrgInvitationsInitialData,
				}),
				queryKey: () => ['orgInvitationsListMine'],
			},
			accept: {
				mutationOptions: (opts?: Record<string, unknown>) => ({
					...(opts ?? {}),
					mutationFn: jest.fn(),
				}),
			},
			decline: {
				mutationOptions: (opts?: Record<string, unknown>) => ({
					...(opts ?? {}),
					mutationFn: jest.fn(),
				}),
			},
		},
	}),
}))

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

beforeEach(() => {
	mockListMineData = listMineFixture
	mockListMineInitialData = listMineFixture
	mockActiveOperationId = null
	mockActiveOperationName = null
	mockMyAssignmentData = null
	mockActiveStatusesData = []
	mockIsTrackingResult = Promise.resolve(true)
	mockLastReportedAtResult = Promise.resolve(null)
	mockPendingRecordCountResult = Promise.resolve(0)
	mockInvitationsData = []
	mockInvitationsInitialData = []
	mockOrgInvitationsData = []
	mockOrgInvitationsInitialData = []
	mockSignOut.mockClear()
	mockDoSignOut.mockClear()
	mockAcceptInvitation.mockClear()
	mockListMineQueryOptions.mockClear()
})

let activeRenderer: TestRenderer.ReactTestRenderer | null = null

afterEach(async () => {
	if (activeRenderer) {
		await act(() => {
			activeRenderer?.unmount()
		})
	}
	activeRenderer = null
})

// Same reasoning as AssetScreen.test.tsx's flushMutationDispatch: react-query's
// notifyManager batches its observer notifications through a scheduled
// callback rather than delivering `initialData` synchronously all the way
// through to "success" status — one flushed tick after the initial render
// lets that batch land before assertions run, instead of hitting an
// intermittent "not wrapped in act(...)" warning/undefined renderer.
async function renderScreen(scheme?: ColorScheme) {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { gcTime: 0, retry: false }, mutations: { gcTime: 0 } },
	})
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(
			withScheme(
				scheme,
				<I18nextProvider i18n={i18n}>
					<QueryClientProvider client={queryClient}>
						<OperationPickerScreen
							// @ts-expect-error — navigation isn't exercised by these assertions
							navigation={{ replace: jest.fn() }}
							// @ts-expect-error — route isn't exercised by these assertions
							route={{}}
							hasAutoSelected
							onAutoSelected={jest.fn()}
						/>
					</QueryClientProvider>
				</I18nextProvider>,
			),
		)
	})
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 0))
	})
	activeRenderer = renderer
	return renderer
}

// One more flush than `renderScreen()` itself waits for: once `activeOperationId`
// resolves, `assignment.myCurrent`/`assetStatus.list` go from disabled to enabled, and
// *their* own resolution needs a further tick to land. Only the badge tests below chain
// that deep; every other caller of `renderScreen()` never enables those queries at all.
async function flushOnce() {
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 0))
	})
}

function allTexts(renderer: TestRenderer.ReactTestRenderer): string[] {
	return renderer.root.findAllByType(Text).map((node) => node.props.children)
}

function isSignOutButton(el: TestRenderer.ReactTestInstance): boolean {
	return el.findAll((node) => node.props?.children === 'Se déconnecter').length > 0
}

// The empty state and the non-empty list both end on a sign-out button.
function findSignOutButton(
	renderer: TestRenderer.ReactTestRenderer,
): TestRenderer.ReactTestInstance | undefined {
	return renderer.root.findAllByType(TouchableOpacity).find(isSignOutButton)
}

// Once the confirmation sheet is open, both it and the standing screen
// button carry the same accessibilityLabel; the sheet's own submit button mounts
// after it, so it's the last match. Scoped to TouchableOpacity itself (not
// findAllByProps) since RN forwards accessibilityLabel to the underlying host view
// too, which would otherwise duplicate each match.
function findSignOutConfirmButton(
	renderer: TestRenderer.ReactTestRenderer,
): TestRenderer.ReactTestInstance | undefined {
	const touchables = renderer.root
		.findAllByType(TouchableOpacity)
		.filter((node) => node.props.accessibilityLabel === 'Se déconnecter')
	return touchables[touchables.length - 1]
}

// Presses the standing button, then the confirmation sheet's own submit
// button, so existing "signs out" assertions still exercise the real flow.
async function confirmSignOut(renderer: TestRenderer.ReactTestRenderer) {
	await act(async () => {
		findSignOutButton(renderer)?.props.onPress()
	})
	await act(async () => {
		await findSignOutConfirmButton(renderer)?.props.onPress()
	})
}

// The operation rows are every touchable except that sign-out button.
function operationRows(renderer: TestRenderer.ReactTestRenderer): TestRenderer.ReactTestInstance[] {
	return renderer.root.findAllByType(TouchableOpacity).filter((el) => !isSignOutButton(el))
}

describe('OperationPickerScreen row enrichment', () => {
	it('shows the "N operations available" header line above the list', async () => {
		const renderer = await renderScreen()
		expect(allTexts(renderer)).toContain('2 Opérations disponibles')
	})

	it('shows each row’s organization initials, organization name, and asset count', async () => {
		const renderer = await renderScreen()
		const texts = allTexts(renderer)
		expect(texts).toContain('SV')
		expect(texts).toContain('BC')
		expect(texts.some((text) => typeof text === 'string' && text.includes('Secours du Val'))).toBe(
			true,
		)
		expect(texts.some((text) => typeof text === 'string' && text.includes('3 moyens'))).toBe(true)
		expect(
			texts.some((text) => typeof text === 'string' && text.includes('Brigade des Cimes')),
		).toBe(true)
		expect(texts.some((text) => typeof text === 'string' && text.includes('0 moyen'))).toBe(true)
	})

	it('shows elapsed time for an ACTIVE Operation with activatedAt set', async () => {
		const renderer = await renderScreen()
		const texts = allTexts(renderer)
		expect(texts.some((text) => typeof text === 'string' && text.includes('2 h 15 min'))).toBe(true)
	})

	it('shows "Non démarrée" for a PREPARING Operation instead of an elapsed time', async () => {
		const renderer = await renderScreen()
		const texts = allTexts(renderer)
		expect(texts.some((text) => typeof text === 'string' && text.includes('Non démarrée'))).toBe(
			true,
		)
	})

	// Had put the connected user's avatar + name on every row, repeating
	// the exact same value already printed once in the header. Removed: a row should
	// only carry what distinguishes it from the others.
	it('does not repeat the connected user’s avatar/name inside operation rows', async () => {
		const renderer = await renderScreen()
		// Added a third TouchableOpacity below the list (the sign-out button), so
		// "every row" means every touchable that isn't it — the count stays exactly 2.
		const rows = operationRows(renderer)
		expect(rows).toHaveLength(2)
		const rowTexts = rows.map((row) => row.findAllByType(Text).map((node) => node.props.children))
		for (const texts of rowTexts) {
			expect(texts).not.toContain('JF')
			expect(texts).not.toContain('Jamie Field')
		}
		// The user's name still appears once, in the header.
		expect(allTexts(renderer)).toContain('Jamie Field')
	})

	// sign-out is now reachable from the non-empty list too, via the same
	// useSignOut flow the empty state already uses.
	it('signs out via useSignOut once the confirmation sheet is confirmed', async () => {
		const renderer = await renderScreen()
		expect(findSignOutButton(renderer)).toBeDefined()
		await confirmSignOut(renderer)
		expect(mockDoSignOut).toHaveBeenCalled()
	})

	// The button used to fire useSignOut() immediately; it now only opens
	// a confirmation naming what's lost (not-yet-sent positions/messages/status
	// changes, same consequence as the deliberate "Effacer les données locales").
	it('does not sign out on the first press — it opens a confirmation sheet instead', async () => {
		const renderer = await renderScreen()
		await act(async () => {
			findSignOutButton(renderer)?.props.onPress()
		})
		expect(mockDoSignOut).not.toHaveBeenCalled()
		expect(allTexts(renderer)).toContain('Se déconnecter ?')
	})
})

// A new Operation created on the PC used to only ever reach this screen on an
// explicit "Rafraîchir" tap. `refetchInterval` is what makes both the periodic poll and
// "refresh on foreground return" happen (react-query's own `refetchOnWindowFocus`, wired
// to `AppState` by `focus-manager.ts`, fires as soon as `refetchInterval` is a real
// number rather than the query's default `false`) — so asserting the config reaches the
// query is what actually exercises this behavior in a unit test, rather than a real timer.
describe('OperationPickerScreen auto-refresh', () => {
	it('polls operationMember.listMine on a real interval instead of only on manual refresh', async () => {
		await renderScreen()
		expect(mockListMineQueryOptions).toHaveBeenCalledWith(undefined, {
			refetchInterval: 15_000,
		})
	})
})

// The per-row status pill is gone; the same information now groups rows
// under one section header per status instead of repeating on every line.
describe('OperationPickerScreen sections by status', () => {
	it('groups rows under two section headers, Active before Preparing, with no per-row status pill', async () => {
		const renderer = await renderScreen()
		const orderedTexts = allTexts(renderer).filter((text) => typeof text === 'string')
		const activeHeaderIndex = orderedTexts.indexOf('Opérations ouvertes')
		const preparingHeaderIndex = orderedTexts.indexOf('Opérations en préparation')
		const activeRowIndex = orderedTexts.indexOf('Pride Lyon')
		const preparingRowIndex = orderedTexts.indexOf('Marathon Paris')

		// AC — fixed order regardless of data: Active's header and row both come
		// before Preparing's.
		expect(activeHeaderIndex).toBeGreaterThanOrEqual(0)
		expect(preparingHeaderIndex).toBeGreaterThan(activeHeaderIndex)
		expect(activeRowIndex).toBeGreaterThan(activeHeaderIndex)
		expect(activeRowIndex).toBeLessThan(preparingHeaderIndex)
		expect(preparingRowIndex).toBeGreaterThan(preparingHeaderIndex)

		// AC — no row carries the old per-row status pill any more.
		const rows = operationRows(renderer)
		const rowTexts = rows.map((row) => row.findAllByType(Text).map((node) => node.props.children))
		for (const texts of rowTexts) {
			expect(texts).not.toContain('Ouverte')
			expect(texts).not.toContain('Préparation')
		}
	})

	it('renders a single section header, never an empty one, when every Operation shares the same status', async () => {
		const onlyActive = listMineFixture.filter((item) => item.operation.status === 'ACTIVE')
		mockListMineData = onlyActive
		mockListMineInitialData = onlyActive
		const renderer = await renderScreen()
		const texts = allTexts(renderer)
		expect(texts).toContain('Opérations ouvertes')
		expect(texts).not.toContain('Opérations en préparation')
	})
})

describe('OperationPickerScreen empty state', () => {
	beforeEach(() => {
		mockListMineData = []
	})

	it("shows the connected user's initials avatar and name above the empty message", async () => {
		const renderer = await renderScreen()
		const texts = allTexts(renderer)
		expect(texts).toContain('JF') // getInitials('Jamie Field')
		expect(texts).toContain('Jamie Field')
		expect(texts.some((text) => typeof text === 'string' && text.includes('rattacher'))).toBe(true)
	})

	// The old message ("Aucune opération…") only stated an absence; a tester
	// hitting this screen before their coordinator has created anything needs to know
	// it's the coordinator's move, and that the screen doesn't need a manual nudge to
	// notice once it happens.
	it('explains that the coordinator is responsible and that the screen updates on its own', async () => {
		const renderer = await renderScreen()
		const texts = allTexts(renderer)
		expect(
			texts.some(
				(text) =>
					typeof text === 'string' && text.includes('Coordinateur') && text.includes('rattacher'),
			),
		).toBe(true)
		expect(
			texts.some(
				(text) => typeof text === 'string' && text.includes('se mettra à jour automatiquement'),
			),
		).toBe(true)
	})

	it('signs out once the confirmation sheet is confirmed', async () => {
		const renderer = await renderScreen()
		expect(findSignOutButton(renderer)).toBeDefined()
		await confirmSignOut(renderer)
		expect(mockDoSignOut).toHaveBeenCalled()
	})

	// Same confirmation gate as the non-empty list's own sign-out button.
	it('does not sign out on the first press — it opens a confirmation sheet instead', async () => {
		const renderer = await renderScreen()
		await act(async () => {
			findSignOutButton(renderer)?.props.onPress()
		})
		expect(mockDoSignOut).not.toHaveBeenCalled()
		expect(allTexts(renderer)).toContain('Se déconnecter ?')
	})

	// With several pending invitations stacked above it, the sign-out button
	// used to have no way to be reached once the empty state's content grew past the
	// viewport (a new account invited to multiple Organizations/Operations, or simply a
	// large accessibility font scale). A ScrollView is what keeps it reachable.
	it('wraps its content in a ScrollView so the sign-out button stays reachable', async () => {
		const renderer = await renderScreen()
		expect(renderer.root.findAllByType(ScrollView)).toHaveLength(1)
		expect(findSignOutButton(renderer)).toBeDefined()
	})
})

// The list can't load offline (`onlineManager` pauses it),
// but the Operation this device already tracks for is known locally
// regardless of network.
describe('OperationPickerScreen offline', () => {
	beforeEach(() => {
		// No `initialData` this list's own mock resolves with while this flag is unset
		// (see mockListMineInitialData above) — genuinely `pending`, and offline (below)
		// keeps it `paused` instead of ever completing.
		mockListMineInitialData = undefined
		onlineManager.setOnline(false)
	})

	afterEach(() => {
		onlineManager.setOnline(true)
	})

	it('offers to resume the locally-tracked Operation by name, not the generic paused placeholder', async () => {
		mockActiveOperationId = 'op-active'
		mockActiveOperationName = 'Pride Lyon'
		const renderer = await renderScreen()
		const texts = allTexts(renderer)
		expect(texts).toContain('Pride Lyon')
		expect(texts).toContain('Reprendre')
		expect(texts).not.toContain('En attente de liaison')
	})

	// Amendment — this screen no longer auto-redirects on its own:
	// resuming a tracked Operation "sans intervention" is now decided at the root,
	// before this screen ever mounts (App.tsx's `resolveRootScreen`, covered by
	// root-screen.test.ts). A `navigation.replace` fired from a `useEffect` in this
	// screen is exactly the flicker the amendment names as the bug —
	// `hasAutoSelected={false}` here is the state a deliberate back-navigation to the
	// picker while still offline and still tracking would produce, and it must not
	// bounce straight back to Main — the offline resume card (with its own explicit
	// button, asserted above) is what the crew sees instead.
	it('does not auto-redirect to Main on its own, even offline with a tracked Operation and hasAutoSelected=false', async () => {
		mockActiveOperationId = 'op-active'
		mockActiveOperationName = 'Pride Lyon'
		const replace = jest.fn()
		let renderer!: TestRenderer.ReactTestRenderer
		await act(async () => {
			renderer = TestRenderer.create(
				<I18nextProvider i18n={i18n}>
					<QueryClientProvider
						client={
							new QueryClient({
								defaultOptions: { queries: { gcTime: 0, retry: false }, mutations: { gcTime: 0 } },
							})
						}
					>
						<OperationPickerScreen
							// @ts-expect-error — only `replace` is exercised here
							navigation={{ replace }}
							// @ts-expect-error — route isn't exercised by these assertions
							route={{}}
							hasAutoSelected={false}
							onAutoSelected={jest.fn()}
						/>
					</QueryClientProvider>
				</I18nextProvider>,
			)
		})
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 0))
		})
		activeRenderer = renderer

		expect(replace).not.toHaveBeenCalled()
		expect(allTexts(renderer)).toContain('Pride Lyon')
		expect(allTexts(renderer)).toContain('Reprendre')
	})

	it('navigates straight into the tracked Operation when the resume button is pressed', async () => {
		mockActiveOperationId = 'op-active'
		mockActiveOperationName = 'Pride Lyon'
		const replace = jest.fn()
		let renderer!: TestRenderer.ReactTestRenderer
		await act(async () => {
			renderer = TestRenderer.create(
				<I18nextProvider i18n={i18n}>
					<QueryClientProvider
						client={
							new QueryClient({
								defaultOptions: { queries: { gcTime: 0, retry: false }, mutations: { gcTime: 0 } },
							})
						}
					>
						<OperationPickerScreen
							// @ts-expect-error — only `replace` is exercised here
							navigation={{ replace }}
							// @ts-expect-error — route isn't exercised by these assertions
							route={{}}
							hasAutoSelected
							onAutoSelected={jest.fn()}
						/>
					</QueryClientProvider>
				</I18nextProvider>,
			)
		})
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 0))
		})
		activeRenderer = renderer

		const resumeButton = renderer.root
			.findAllByType(TouchableOpacity)
			.find((el) => el.findAll((node) => node.props?.children === 'Reprendre').length > 0)
		expect(resumeButton).toBeDefined()
		await act(async () => {
			resumeButton?.props.onPress()
		})
		expect(replace).toHaveBeenCalledWith('Main', { operationId: 'op-active' })
	})

	it('falls back to the shared paused placeholder when nothing is locally tracked', async () => {
		const renderer = await renderScreen()
		const texts = allTexts(renderer)
		expect(texts).toContain('En attente de liaison')
	})
})

// The badge must never say "Vous transmettez ici" from intent alone; it has to
// have observed an Assignment, a running SDK, and a recently-retained batch.
describe('OperationPickerScreen transmission badge', () => {
	it('shows "Vous transmettez ici" when Assignment, SDK state, and a fresh retained batch all check out', async () => {
		mockActiveOperationId = 'op-active'
		mockMyAssignmentData = { assetStatusId: 'status-available' }
		mockActiveStatusesData = [{ id: 'status-available', code: 'available' }]
		mockIsTrackingResult = Promise.resolve(true)
		mockLastReportedAtResult = Promise.resolve(new Date())

		const renderer = await renderScreen()
		await flushOnce()
		const texts = allTexts(renderer)
		expect(texts).toContain('Vous transmettez ici')
	})

	// The bug this ticket names first: a missing Assignment used to fall through to
	// "not paused" and therefore "transmitting" (the server drops that write behind a 2xx, so
	// the server never even sees it).
	it('shows the silent-but-tracked badge, not "transmitting", when there is no Assignment on the tracked Operation', async () => {
		mockActiveOperationId = 'op-active'
		mockMyAssignmentData = null
		mockIsTrackingResult = Promise.resolve(true)
		mockLastReportedAtResult = Promise.resolve(new Date())

		const renderer = await renderScreen()
		await flushOnce()
		const texts = allTexts(renderer)
		expect(texts).toContain('Suivi ici, rien ne part')
		expect(texts).not.toContain('Vous transmettez ici')
	})

	it('shows the silent-but-tracked badge, not "transmitting", when the SDK is not running', async () => {
		mockActiveOperationId = 'op-active'
		mockMyAssignmentData = { assetStatusId: 'status-available' }
		mockActiveStatusesData = [{ id: 'status-available', code: 'available' }]
		mockIsTrackingResult = Promise.resolve(false)
		mockLastReportedAtResult = Promise.resolve(new Date())

		const renderer = await renderScreen()
		await flushOnce()
		const texts = allTexts(renderer)
		expect(texts).toContain('Suivi ici, rien ne part')
		expect(texts).not.toContain('Vous transmettez ici')
	})

	// A stale mark alone isn't silence: the native queue backing up alongside it is
	// what makes this genuine (records captured, never acknowledged — a real network cut,
	// a dead session).
	it('shows the silent-but-tracked badge, not "transmitting", once the last retained batch is stale AND the native queue has backed-up records', async () => {
		mockActiveOperationId = 'op-active'
		mockMyAssignmentData = { assetStatusId: 'status-available' }
		mockActiveStatusesData = [{ id: 'status-available', code: 'available' }]
		mockIsTrackingResult = Promise.resolve(true)
		mockLastReportedAtResult = Promise.resolve(new Date(Date.now() - 60 * 60_000))
		mockPendingRecordCountResult = Promise.resolve(12)

		const renderer = await renderScreen()
		await flushOnce()
		const texts = allTexts(renderer)
		expect(texts).toContain('Suivi ici, rien ne part')
		expect(texts).not.toContain('Vous transmettez ici')
	})

	// The production bug: a device that transmitted fine in the background for an
	// hour (native queue stayed empty — nothing failed to deliver), where the mark only
	// looks stale because nothing was watching `onHttp` to refresh it. Must show no badge
	// at all rather than falsely claiming silence.
	it('shows no emission badge, not the silent one, when the mark is stale but the native queue is empty', async () => {
		mockActiveOperationId = 'op-active'
		mockMyAssignmentData = { assetStatusId: 'status-available' }
		mockActiveStatusesData = [{ id: 'status-available', code: 'available' }]
		mockIsTrackingResult = Promise.resolve(true)
		mockLastReportedAtResult = Promise.resolve(new Date(Date.now() - 60 * 60_000))
		mockPendingRecordCountResult = Promise.resolve(0)

		const renderer = await renderScreen()
		await flushOnce()
		const texts = allTexts(renderer)
		expect(texts).not.toContain('Suivi ici, rien ne part')
		expect(texts).not.toContain('Vous transmettez ici')
	})

	// Keeps its own copy even though the underlying cause (a paused Moyen)
	// is, structurally, another kind of silence — it must not collapse into the generic one.
	it('keeps the dedicated "Ici, en pause" copy for a paused Moyen rather than the generic silent one', async () => {
		mockActiveOperationId = 'op-active'
		mockMyAssignmentData = { assetStatusId: 'status-unavailable' }
		mockActiveStatusesData = [{ id: 'status-unavailable', code: 'unavailable' }]
		mockIsTrackingResult = Promise.resolve(true)
		mockLastReportedAtResult = Promise.resolve(new Date())

		const renderer = await renderScreen()
		await flushOnce()
		const texts = allTexts(renderer)
		expect(texts).toContain('Ici, en pause')
		expect(texts).not.toContain('Suivi ici, rien ne part')
		expect(texts).not.toContain('Vous transmettez ici')
	})

	// The first render must not assert emission before it has observed it — not even the
	// honest-sounding "silent" copy, which would itself be a guess made before the facts
	// are in.
	it('shows no emission badge at all while the SDK-tracking fact has not resolved yet', async () => {
		mockActiveOperationId = 'op-active'
		mockMyAssignmentData = { assetStatusId: 'status-available' }
		mockActiveStatusesData = [{ id: 'status-available', code: 'available' }]
		mockLastReportedAtResult = Promise.resolve(new Date())
		// Deliberately never resolves within this test — same "simulates a fact still in
		// flight" idiom the invitations tests above use for an offline query.
		mockIsTrackingResult = new Promise<boolean>(() => {})

		const renderer = await renderScreen()
		await flushOnce()
		const texts = allTexts(renderer)
		expect(texts).not.toContain('Vous transmettez ici')
		expect(texts).not.toContain('Suivi ici, rien ne part')
		expect(texts).not.toContain('Ici, en pause')
		// It's 'unknown', not 'disconnected': the row for the tracked Operation is still
		// there, and the top banner must not claim nothing is tracked either.
		expect(texts).not.toContain('Vous ne transmettez sur aucune Opération.')
	})

	// The new fact follows the exact same `factsReady` discipline as the two
	// facts above it: unresolved means "unknown", never a guess built from its default.
	it('shows no emission badge at all while the pending-record-count fact has not resolved yet', async () => {
		mockActiveOperationId = 'op-active'
		mockMyAssignmentData = { assetStatusId: 'status-available' }
		mockActiveStatusesData = [{ id: 'status-available', code: 'available' }]
		mockIsTrackingResult = Promise.resolve(true)
		mockLastReportedAtResult = Promise.resolve(new Date(Date.now() - 60 * 60_000))
		// Deliberately never resolves within this test — same idiom as the SDK-tracking
		// case above.
		mockPendingRecordCountResult = new Promise<number>(() => {})

		const renderer = await renderScreen()
		await flushOnce()
		const texts = allTexts(renderer)
		expect(texts).not.toContain('Vous transmettez ici')
		expect(texts).not.toContain('Suivi ici, rien ne part')
		expect(texts).not.toContain('Ici, en pause')
		expect(texts).not.toContain('Vous ne transmettez sur aucune Opération.')
	})
})

// PendingInvitationsSection itself (rendering, ordering, kind colors,
// accept/decline, offline-pending behavior) is covered in isolation by
// PendingInvitationsSection.test.tsx. What's screen-specific and stays here: that
// accepting an Operation Invitation actually refreshes the Operation list below
// it (a real cross-component effect, beyond "the right mutation key was
// invalidated"), and that the section renders above the empty-state message.
describe('OperationPickerScreen pending invitations integration', () => {
	it('accepting an Operation Invitation removes it and makes its Operation immediately selectable, without any extra gesture', async () => {
		mockInvitationsData = invitationsFixture
		mockInvitationsInitialData = invitationsFixture
		// Simulates the server-side effect of `operationInvitation.accept`: the
		// invitation is gone and the new Operation now shows up in `listMine`.
		mockAcceptInvitation.mockImplementationOnce(async () => {
			mockInvitationsData = []
			mockListMineData = [
				...listMineFixture,
				{
					id: 'membership-invited',
					role: 'MEMBER',
					operation: {
						id: 'op-invited',
						name: 'Trail des Cimes',
						status: 'PREPARING',
						activatedAt: null,
						organizations: [
							{ id: 'org-3', name: 'Secours en montagne', tag: 'SM', logoUrl: null, isOwner: true },
						],
						assetCount: 0,
						memberCount: 1,
					},
				},
			]
			return undefined
		})
		const renderer = await renderScreen()

		const acceptButton = renderer.root
			.findAllByType(TouchableOpacity)
			.find((el) => el.findAll((node) => node.props?.children === 'Accepter').length > 0)
		expect(acceptButton).toBeDefined()
		await act(async () => {
			acceptButton?.props.onPress()
			// Two ticks: one for the mutation's own promise to settle (`onSuccess`
			// fires, `invalidateQueries` is called), a second for the refetches it
			// triggers to resolve and flow back into the render.
			await new Promise((resolve) => setTimeout(resolve, 0))
			await new Promise((resolve) => setTimeout(resolve, 0))
		})

		expect(mockAcceptInvitation.mock.calls[0]?.[0]).toEqual({ id: 'invitation-1' })
		const texts = allTexts(renderer)
		expect(texts).not.toContain('Invitations en attente')
		expect(texts).toContain('Trail des Cimes')
		expect(texts).toContain('3 Opérations disponibles')
	})

	it('shows the pending-invitations section (either kind) above the empty message when the user has no Operations yet', async () => {
		mockListMineData = []
		mockListMineInitialData = []
		mockInvitationsData = invitationsFixture
		mockInvitationsInitialData = invitationsFixture
		mockOrgInvitationsData = orgInvitationsFixture
		mockOrgInvitationsInitialData = orgInvitationsFixture
		const renderer = await renderScreen()
		const texts = allTexts(renderer)
		expect(texts).toContain('Invitations en attente')
		expect(texts).toContain('Trail des Cimes')
		expect(texts).toContain('Secours du Val')
		expect(texts.some((text) => typeof text === 'string' && text.includes('rattacher'))).toBe(true)
	})
})

describe('OperationPickerScreen, dark theme', () => {
	it('paints only dark colors', async () => {
		const renderer = await renderScreen('dark')
		expect(lightOnlyColors(renderer.root)).toEqual([])
		expect(paintsDarkSurface(renderer.root)).toBe(true)
	})
})
