// ProfileScreen now reads the SDK's state through the location provider, so
// this suite has to stub it like every other consumer does: the real module imports
// the transistorsoft native SDK, which does not exist under Jest.
export const mockLocationDiagnostics = {
	setForcedMoving: jest.fn(async (_isMoving: boolean) => ({ enabled: true, isMoving: true })),
	readState: jest.fn(async () => ({ enabled: true, isMoving: false })),
	onStateChange: jest.fn((_listener: unknown) => () => {}),
}
// Same reasoning for the battery optimization surface: the screen reaches it
// through the provider, never through the SDK.
export const mockBatteryOptimization = {
	readStatus: jest.fn(async () => ({
		available: true,
		exempt: false,
		seen: false,
		lastSeenAt: null as Date | null,
	})),
	openSettings: jest.fn(async () => {}),
}
jest.mock('../lib/location', () => ({
	locationProvider: {
		requestPermission: jest.fn(),
		start: jest.fn(),
		stop: jest.fn(),
		getCurrentLocation: jest.fn(),
		diagnostics: {
			setForcedMoving: (isMoving: boolean) => mockLocationDiagnostics.setForcedMoving(isMoving),
			readState: () => mockLocationDiagnostics.readState(),
			onStateChange: (listener: unknown) => mockLocationDiagnostics.onStateChange(listener),
		},
		batteryOptimization: {
			readStatus: () => mockBatteryOptimization.readStatus(),
			openSettings: () => mockBatteryOptimization.openSettings(),
		},
	},
}))

import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { I18nextProvider } from 'react-i18next'
import { NativeModules, TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { FieldOutboxApi } from '../hooks/useFieldOutbox'
import type { LocationReading } from '../lib/location/types'
import type { ServerProfile } from '../lib/server-profile'
import type { ColorScheme } from '../theme'
import { withScheme } from '../theme/dark-render.test-harness'
import { ProfileScreen } from './ProfileScreen'

// The battery optimization status is re-read whenever the app returns to the
// foreground (the action's whole flow leaves for the system settings screen). Pinned here
// rather than left to the jsdom AppState default, which is not `active` — same precedent
// and reason as MapScreen.test.tsx. Mutable so the "returns from the system screen" test
// below can drive a real background → foreground transition.
jest.mock('../hooks/useAppStateActive', () => ({ useAppStateActive: () => mockState.appActive }))

// The degraded-state notifications card is re-read on the same foreground
// signal as the battery exemption above. Mocked the same way notify-kit-provider.ts's
// own real implementation would be exercised by a device (which Jest never has): default
// to 'granted' so every test that doesn't care about this card sees none.
jest.mock('../lib/notifications', () => ({
	getNotificationPermissionStatus: () => Promise.resolve(mockState.notificationPermissionStatus),
	// 'unavailable' hides the critical-alerts card, so the other tests never see it.
	getCriticalAlertState: () => Promise.resolve('unavailable'),
	requestCriticalAlertPermission: () => Promise.resolve(),
}))

// Out of scope for this file — LanguagePicker's own behavior is covered by
// LanguagePicker.test.tsx (same reasoning/precedent as LoginScreen.test.tsx
// stubbing it), and stubbing it here avoids touching the real AsyncStorage
// module this test file doesn't mock.
jest.mock('../components/LanguagePicker', () => ({
	LanguagePicker: () => null,
}))

// The app version comes from the RNDeviceInfo *native module* via
// NativeModules (see lib/app-version.ts). A mutable holder for its constants
// lets one test simulate the native module being absent; installed
// on NativeModules in beforeEach so every test starts from a fixed
// versionName/versionCode and the card content is deterministic. Private to
// this harness — no describe block reaches for it directly, only for the
// NativeModules value it seeds.
let mockDeviceInfoConstants: { appVersion: string; buildNumber: string } | undefined

jest.mock('../hooks/useFieldSession', () => ({
	useFieldSession: () => ({
		session: { user: { name: 'Jamie Field', email: 'jamie@example.test' } },
		source: 'live',
		isPending: false,
	}),
}))

// Logout now goes through the useSignOut hook (deregisters the push device
// first); its logic is covered by sign-out.test.ts, so stub it here. A stable mock
// (not a fresh jest.fn() per render) so the confirmation-flow tests can assert
// on it.
export const mockDoSignOut = jest.fn().mockResolvedValue(undefined)
jest.mock('../hooks/useSignOut', () => ({ useSignOut: () => mockDoSignOut }))

// Mocked directly rather than through real AsyncStorage (same
// reasoning as LanguagePicker above: keeps this file from needing to mock
// AsyncStorage just to exercise unrelated card content). Mutable so
// individual tests can control the resolved persisted value.
export const mockLoadStoredFieldDebugLogging = jest.fn()
export const mockPersistFieldDebugLogging = jest.fn()
export const mockSetFieldDebugLoggingEnabled = jest.fn()

jest.mock('../lib/field-debug', () => ({
	loadStoredFieldDebugLogging: (...args: unknown[]) => mockLoadStoredFieldDebugLogging(...args),
	persistFieldDebugLogging: (...args: unknown[]) => mockPersistFieldDebugLogging(...args),
	setFieldDebugLoggingEnabled: (...args: unknown[]) => mockSetFieldDebugLoggingEnabled(...args),
}))

export const mockGetFieldDebugLog = jest.fn()

jest.mock('../lib/location/debug-log', () => ({
	getFieldDebugLog: (...args: unknown[]) => mockGetFieldDebugLog(...args),
}))

// Mocked the same way as getFieldDebugLog above, for the same reason.
export const mockExportDiagnosticLog = jest.fn()
export const mockLogDiagnosticEvent = jest.fn()

jest.mock('../lib/diagnostic-log', () => ({
	exportDiagnosticLog: (...args: unknown[]) => mockExportDiagnosticLog(...args),
	logDiagnosticEvent: (...args: unknown[]) => mockLogDiagnosticEvent(...args),
}))

export const LOCAL_PROFILE: ServerProfile = {
	id: 'local',
	label: 'Local',
	apiUrl: 'http://localhost:3002',
	requestOrigin: 'http://localhost:5173',
	mapStyleUrl: 'https://tiles.openfreemap.org/styles/liberty',
}

// ServerPickerModal (rendered unconditionally now, behind the version-tap
// gesture) reads real helpers off this same module (`canUseServerSelection`,
// `OFFGRID_LABEL`) at every render regardless of its own `visible` prop — a bare
// object mock missing them throws the moment this screen renders. `requireActual`
// keeps everything real except the one seam this file actually needs to control.
jest.mock('../lib/server-profile', () => {
	const actual = jest.requireActual('../lib/server-profile')
	return {
		...actual,
		useServerProfile: () => ({
			profile: mockState.profile,
			availableProfiles: [mockState.profile],
			offgridAddress: mockState.offgridAddress,
			localAddress: '',
			setProfile: jest.fn(),
		}),
	}
})

const membershipFixture = {
	id: 'membership-1',
	role: 'MEMBER',
	operation: { id: 'op-1', owningOrganizationId: 'org-1' },
}
const organizationFixture = { id: 'org-1', name: 'Secours du Val' }
const statusesFixture = [
	{ id: 'status-available', code: 'available', label: null },
	{ id: 'status-unavailable', code: 'unavailable', label: null },
]
const assignmentFixture = { id: 'assignment-1', assetStatusId: 'status-unavailable' }

jest.mock('../lib/trpc', () => {
	function fakeQuery<T>(key: string, data: () => T) {
		return (_input?: unknown, _opts?: unknown) => {
			const value = data()
			return { queryKey: [key], queryFn: () => Promise.resolve(value), initialData: value }
		}
	}
	return {
		useTRPC: () => ({
			operationMember: {
				listMine: { queryOptions: fakeQuery('listMine', () => [membershipFixture]) },
			},
			organization: {
				get: { queryOptions: fakeQuery('organization', () => organizationFixture) },
			},
			// TransmissionDetailSheet's own resume-and-send flow reads these two,
			// unconditionally (the `enabled: visible` guard only stops the real fetch, not
			// the hook declaration), same as every other always-mounted sheet in this file.
			assignment: {
				myCurrent: { queryOptions: fakeQuery('assignmentMyCurrent', () => assignmentFixture) },
			},
			assetStatus: {
				list: { queryOptions: fakeQuery('assetStatusList', () => statusesFixture) },
			},
			// DeleteAccountSheet (rendered by ProfileScreen's danger zone) subscribes
			// to this one. Never invoked here: these tests only ever open the sheet's
			// entry point, not its destructive button.
			account: {
				deleteMyAccount: {
					mutationOptions: (opts?: Record<string, unknown>) => ({
						...(opts ?? {}),
						mutationFn: async () => ({ deleted: true }),
					}),
				},
			},
			// FeedbackSection (rendered by ProfileScreen) subscribes to this mutation.
			feedback: {
				submit: {
					mutationOptions: (opts?: Record<string, unknown>) => ({
						...(opts ?? {}),
						mutationFn: async () => ({ id: 'feedback-1' }),
					}),
				},
			},
		}),
	}
})

// "leave operation" is owned by MainTabs and passed in; the screen just
// wires the button (now behind its own confirm sheet) to it.
export const mockOnLeaveOperation = jest.fn().mockResolvedValue(undefined)
// Same precedent, for the pause exit door's own MainTabs-owned action.
export const mockOnPauseNow = jest.fn()
// "Reprendre le suivi"'s own MainTabs-owned action.
export const mockOnResume = jest.fn()
// The transmission card's own MainTabs-owned action.
export const mockOnSendNow = jest.fn()
export const mockOutboxSubmit = jest.fn().mockResolvedValue({ kind: 'sent' })

// Every mutable piece of mock render state the tree/mocks above read, grouped
// into one object rather than individual `let` bindings: a split test file importing
// this harness can only mutate a *property* of an imported binding, never reassign the
// binding itself (`import { mockIsPaused }` then `mockIsPaused = true` is invalid ES
// module syntax) — `mockState.isPaused = true` has no such restriction. `rerender` joins
// the group for the same reason. Same precedent as MapScreen.test-harness.tsx's mockData.
export const mockState = {
	profile: LOCAL_PROFILE as ServerProfile,
	offgridAddress: '',
	appActive: true,
	notificationPermissionStatus: 'granted' as 'granted' | 'denied' | 'not-determined',
	isPaused: false,
	// The pause waits in the outbox.
	pauseQueued: false,
	hasAssignment: true,
	lastReading: null as LocationReading | null,
	lastReportedAt: null as Date | null,
	// Unset: a time set here was sent since launch, unless a test says otherwise.
	hasSentSinceLaunch: undefined as boolean | undefined,
	isSending: false,
	// "granted" by default; the dedicated describe block overrides it.
	locationPermissionDenied: false,
	// re-renders the tree currently under test, so a test can make the mocked
	// useAppStateActive value take effect. Set by renderProfileScreen below.
	rerender: () => {},
}

const fakeOutbox = {
	entries: [],
	enqueue: jest.fn(),
	cancel: jest.fn(),
	dismiss: jest.fn(),
	drain: jest.fn(),
	submit: mockOutboxSubmit,
} as unknown as FieldOutboxApi

beforeEach(() => {
	jest.clearAllMocks()
	mockOnLeaveOperation.mockResolvedValue(undefined)
	mockOutboxSubmit.mockResolvedValue({ kind: 'sent' })
	mockState.profile = LOCAL_PROFILE
	mockState.offgridAddress = ''
	mockDeviceInfoConstants = { appVersion: '1.2.3', buildNumber: '42' }
	;(NativeModules as Record<string, unknown>).RNDeviceInfo = {
		getConstants: () => mockDeviceInfoConstants,
	}
	mockLoadStoredFieldDebugLogging.mockResolvedValue(false)
	// Reset to "offerable"; each test that cares states its own status.
	mockBatteryOptimization.readStatus.mockResolvedValue({
		available: true,
		exempt: false,
		seen: false,
		lastSeenAt: null,
	})
	mockBatteryOptimization.openSettings.mockResolvedValue(undefined)
	mockState.appActive = true
	// Reset to "granted"; each test that cares states its own status.
	mockState.notificationPermissionStatus = 'granted'
	// "has a Moyen, not paused" so the pause door renders; overridden per test.
	mockState.isPaused = false
	mockState.pauseQueued = false
	mockState.hasAssignment = true
	mockState.lastReading = null
	mockState.lastReportedAt = null
	mockState.hasSentSinceLaunch = undefined
	mockState.isSending = false
	mockState.locationPermissionDenied = false
	// GET /health, not tRPC (same rationale as apps/command's profile page).
	global.fetch = jest.fn().mockResolvedValue({
		json: () => Promise.resolve({ status: 'ok', sha: 'abc1234', builtAt: '2026-07-30T12:00:00Z' }),
	})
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

// Extracted so a test can re-render the same tree (TestRenderer.update) to drive an
// AppState transition through the mocked hook.
function profileScreenTree(i18n: ReturnType<typeof createI18nInstance>, queryClient: QueryClient) {
	return (
		<I18nextProvider i18n={i18n}>
			<QueryClientProvider client={queryClient}>
				<ProfileScreen
					operationId="op-1"
					reportedRoute="Map"
					onLeaveOperation={mockOnLeaveOperation}
					onPauseNow={mockOnPauseNow}
					pauseQueued={mockState.pauseQueued}
					onResume={mockOnResume}
					isPaused={mockState.isPaused}
					hasAssignment={mockState.hasAssignment}
					lastReading={mockState.lastReading}
					lastReportedAt={mockState.lastReportedAt}
					hasSentSinceLaunch={mockState.hasSentSinceLaunch ?? mockState.lastReportedAt != null}
					isSending={mockState.isSending}
					onSendNow={mockOnSendNow}
					locationPermissionDenied={mockState.locationPermissionDenied}
					liaisonStatus="established"
					outbox={fakeOutbox}
				/>
			</QueryClientProvider>
		</I18nextProvider>
	)
}

export async function renderProfileScreen(scheme?: ColorScheme) {
	const i18n = createI18nInstance('fr')
	const queryClient = new QueryClient({
		defaultOptions: { queries: { gcTime: 0, retry: false } },
	})
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(withScheme(scheme, profileScreenTree(i18n, queryClient)))
		// Flushes the debug-logging toggle's own mount effect
		// (loadStoredFieldDebugLogging().then(setDebugLogging)) before any test
		// asserts on its initial state.
		await Promise.resolve()
		await Promise.resolve()
	})
	activeRenderer = renderer
	mockState.rerender = () =>
		renderer.update(withScheme(scheme, profileScreenTree(i18n, queryClient)))
	return renderer
}

// Most of this screen's content now lives behind a sheet, opened by tapping
// its own SettingsRow (a TouchableOpacity whose accessibilityLabel is the row's title
// by default). Shared by every describe block below that needs to reach inside one.
export async function openRow(
	renderer: TestRenderer.ReactTestRenderer,
	accessibilityLabel: string,
) {
	const row = renderer.root
		.findAllByType(TouchableOpacity)
		.find((node) => node.props.accessibilityLabel === accessibilityLabel)
	await act(async () => {
		row?.props.onPress()
		await Promise.resolve()
		await Promise.resolve()
	})
}
