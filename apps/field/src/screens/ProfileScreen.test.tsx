import {
	Linking,
	NativeModules,
	ScrollView,
	Share,
	Switch,
	Text,
	TouchableOpacity,
} from 'react-native'
import type TestRenderer from 'react-test-renderer'
import { act } from 'react-test-renderer'

import { lightOnlyColors, paintsDarkSurface } from '../theme/dark-render.test-harness'
import {
	LOCAL_PROFILE,
	mockBatteryOptimization,
	mockExportDiagnosticLog,
	mockGetFieldDebugLog,
	mockLoadStoredFieldDebugLogging,
	mockLocationDiagnostics,
	mockLogDiagnosticEvent,
	mockPersistFieldDebugLogging,
	mockSetFieldDebugLoggingEnabled,
	mockState,
	openRow,
	renderProfileScreen,
} from './ProfileScreen.test-harness'

describe('ProfileScreen server card', () => {
	it("shows the currently active server's label", async () => {
		mockState.profile = { ...LOCAL_PROFILE, id: 'production', label: 'Production' }
		const renderer = await renderProfileScreen()

		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).toContain('Production')
	})

	it('reflects the real useServerProfile() value, not a static one, across different active profiles', async () => {
		mockState.profile = LOCAL_PROFILE
		const localRenderer = await renderProfileScreen()
		expect(localRenderer.root.findAllByType(Text).map((node) => node.props.children)).toContain(
			'Local',
		)

		mockState.profile = { ...LOCAL_PROFILE, id: 'production', label: 'Production' }
		const productionRenderer = await renderProfileScreen()
		expect(
			productionRenderer.root.findAllByType(Text).map((node) => node.props.children),
		).toContain('Production')
	})

	it('also shows the configured address for the Boîtier local (offgrid) profile', async () => {
		mockState.profile = {
			id: 'offgrid',
			// Was "Hors-ligne" (see server-profile.ts's OFFGRID_LABEL comment).
			label: 'Boîtier local',
			apiUrl: 'http://192.168.1.50:3002',
			requestOrigin: 'http://localhost:5173',
			mapStyleUrl: 'https://tiles.openfreemap.org/styles/liberty',
		}
		mockState.offgridAddress = '192.168.1.50:3002'
		const renderer = await renderProfileScreen()

		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).toContain('Boîtier local · 192.168.1.50:3002')
	})

	it('does not append an address for a non-offgrid profile', async () => {
		const renderer = await renderProfileScreen()

		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).toContain('Local')
		expect(values.some((value) => typeof value === 'string' && value.includes('·'))).toBe(false)
	})
})

// The "Serveur" row only earns its place once it teaches something: a
// tester reading "Serveur : Production" on their own default device learns nothing
// (Story 12). Same visibility predicate as LoginScreen's pill (shouldShowServerPicker),
// exercised here through the real module (requireActual, see the mock above).
describe('ProfileScreen "Serveur" row visibility', () => {
	const originalDev = (globalThis as { __DEV__?: boolean }).__DEV__

	afterEach(() => {
		;(globalThis as { __DEV__?: boolean }).__DEV__ = originalDev
	})

	it('hides the row outside a dev build when the active profile is already the default (a tester on Production)', async () => {
		;(globalThis as { __DEV__?: boolean }).__DEV__ = false
		mockState.profile = { ...LOCAL_PROFILE, id: 'production', label: 'Production' }
		const renderer = await renderProfileScreen()

		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).not.toContain('Production')
	})

	// Story 12/7 — the gap the review flagged: without this branch a crew
	// already configured on their off-grid box would lose the only place (besides
	// the login pill) confirming which server they're pointed at, in a release build.
	it('shows the row outside a dev build when the active profile is off-grid (a device configured on a box)', async () => {
		;(globalThis as { __DEV__?: boolean }).__DEV__ = false
		mockState.profile = {
			id: 'offgrid',
			label: 'Boîtier local',
			apiUrl: 'http://192.168.1.50:3002',
			requestOrigin: 'http://localhost:5173',
			mapStyleUrl: 'https://tiles.openfreemap.org/styles/liberty',
		}
		mockState.offgridAddress = '192.168.1.50:3002'
		const renderer = await renderProfileScreen()

		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).toContain('Boîtier local · 192.168.1.50:3002')
	})

	it('shows the row in a dev build regardless of the active profile', async () => {
		;(globalThis as { __DEV__?: boolean }).__DEV__ = true
		mockState.profile = { ...LOCAL_PROFILE, id: 'production', label: 'Production' }
		const renderer = await renderProfileScreen()

		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).toContain('Production')
	})
})

// The "Compte" card's new identity row (avatar/name/email), replacing the
// old standalone centered header.
describe('ProfileScreen identity row', () => {
	it("shows the caller's name and email", async () => {
		const renderer = await renderProfileScreen()
		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).toContain('Jamie Field')
		expect(values).toContain('jamie@example.test')
	})
})

// The "Aide" row opens the embedded help in place, not the browser.
describe('ProfileScreen help row', () => {
	it('opens the embedded help in place, and Back returns to the menu', async () => {
		const openURLSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
		const renderer = await renderProfileScreen()

		const row = renderer.root
			.findAllByType(TouchableOpacity)
			.find((node) => node.props.accessibilityLabel === 'Aide')
		await act(async () => row?.props.onPress())
		const back = renderer.root.findByProps({ testID: 'help-back' })
		expect(openURLSpy).not.toHaveBeenCalled()
		await act(async () => back.props.onPress())
		expect(renderer.root.findAllByProps({ testID: 'help-search' })).toHaveLength(0)
		openURLSpy.mockRestore()
	})
})

// Everything below now opens inside the "Diagnostic" sheet rather than
// sitting always-expanded inline: every test that reaches into DiagnosticsSection's own
// content opens that sheet first.
describe('ProfileScreen version display', () => {
	it("shows the app's own versionName/versionCode", async () => {
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Diagnostic')

		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).toContain('1.2.3 (42)')
	})

	it("falls back to '—' instead of crashing when the native DeviceInfo module is unavailable", async () => {
		// The recurrence's actual state: the native module never registered, so
		// NativeModules.RNDeviceInfo is null (not a throwing getVersion()).
		;(NativeModules as Record<string, unknown>).RNDeviceInfo = undefined

		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Diagnostic')

		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).toContain('—')
		expect(values).not.toContain('1.2.3 (42)')
	})

	it("fetches and shows the connected server's API version from /health", async () => {
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Diagnostic')
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 0))
			await new Promise((resolve) => setTimeout(resolve, 0))
		})

		expect(global.fetch).toHaveBeenCalledWith('http://localhost:3002/health')
		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).toContain('abc1234 (2026-07-30T12:00:00Z)')
	})
})

describe('ProfileScreen field debug section', () => {
	// The debug-logging toggle is the first Switch in the tree; the feedback
	// section adds a second (its "attach diagnostic log" toggle) and a third follows
	// ("force moving"), so these select by testID — selecting by index broke on both.
	const debugSwitch = (renderer: TestRenderer.ReactTestRenderer) =>
		renderer.root
			.findAllByType(Switch)
			.filter((node) => node.props.testID === 'field-debug-logging-switch')[0]

	it('initializes the toggle from the persisted value', async () => {
		mockLoadStoredFieldDebugLogging.mockResolvedValue(true)
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Diagnostic')

		expect(debugSwitch(renderer).props.value).toBe(true)
	})

	// The position-pipeline card. The display decisions themselves live in
	// ../lib/location-sdk-state (pure, tested there); what this pins is the wiring: the
	// screen must reach the SDK through the provider, and must never touch it on its own.
	const forceMovingSwitch = (renderer: TestRenderer.ReactTestRenderer) =>
		renderer.root
			.findAllByType(Switch)
			.filter((node) => node.props.testID === 'force-moving-switch')[0]

	it('reads the SDK state through the provider on mount, without forcing anything', async () => {
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Diagnostic')

		expect(mockLocationDiagnostics.readState).toHaveBeenCalled()
		// The whole point of the card is that it is inert until touched.
		expect(mockLocationDiagnostics.setForcedMoving).not.toHaveBeenCalled()
		expect(forceMovingSwitch(renderer).props.value).toBe(false)
	})

	it('forces the SDK out of stationary when the switch is turned on', async () => {
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Diagnostic')

		await act(async () => {
			await forceMovingSwitch(renderer).props.onValueChange(true)
		})

		expect(mockLocationDiagnostics.setForcedMoving).toHaveBeenCalledWith(true)
		expect(forceMovingSwitch(renderer).props.value).toBe(true)
	})

	it('puts the switch back when the SDK refuses', async () => {
		// Otherwise it would claim a state the SDK never entered — the same false
		// reassurance this card exists to remove.
		mockLocationDiagnostics.setForcedMoving.mockRejectedValueOnce(new Error('nope'))
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Diagnostic')

		await act(async () => {
			await forceMovingSwitch(renderer).props.onValueChange(true)
		})

		expect(forceMovingSwitch(renderer).props.value).toBe(false)
	})

	it('defaults to off when nothing has been persisted yet', async () => {
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Diagnostic')

		expect(debugSwitch(renderer).props.value).toBe(false)
	})

	it('persists and applies the flag immediately on toggle', async () => {
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Diagnostic')

		await act(async () => {
			debugSwitch(renderer).props.onValueChange(true)
		})

		expect(mockSetFieldDebugLoggingEnabled).toHaveBeenCalledWith(true)
		expect(mockPersistFieldDebugLogging).toHaveBeenCalledWith(true)
		expect(debugSwitch(renderer).props.value).toBe(true)
	})

	function findExportButton(renderer: TestRenderer.ReactTestRenderer) {
		return renderer.root
			.findAllByType(TouchableOpacity)
			.find((node) =>
				node
					.findAllByType(Text)
					.some((textNode) => textNode.props.children === 'Exporter les journaux de position'),
			)
	}

	it('shares the native SDK log content when export succeeds', async () => {
		mockGetFieldDebugLog.mockResolvedValue('2026-07-29 17:35:00.000 INFO onLocation')
		const shareSpy = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' })
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Diagnostic')

		await act(async () => {
			findExportButton(renderer)?.props.onPress()
			await Promise.resolve()
			await Promise.resolve()
		})

		expect(shareSpy).toHaveBeenCalledWith({
			message: '2026-07-29 17:35:00.000 INFO onLocation',
		})
		shareSpy.mockRestore()
	})

	it('shows an error message when export fails, without throwing', async () => {
		mockGetFieldDebugLog.mockRejectedValue(new Error('log read failed'))
		const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {})
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Diagnostic')

		await act(async () => {
			findExportButton(renderer)?.props.onPress()
			await Promise.resolve()
			await Promise.resolve()
		})

		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).toContain('Impossible d’exporter les journaux.')
		warnSpy.mockRestore()
	})
})

describe('ProfileScreen diagnostic log section', () => {
	function findDiagnosticExportButton(renderer: TestRenderer.ReactTestRenderer) {
		return renderer.root
			.findAllByType(TouchableOpacity)
			.find((node) =>
				node
					.findAllByType(Text)
					.some((textNode) => textNode.props.children === 'Exporter les logs de diagnostic'),
			)
	}

	it('requests a 2-hour window and shares the resulting log when export succeeds', async () => {
		mockExportDiagnosticLog.mockResolvedValue('[2026-07-30T12:00:00.000Z] ERROR: boom')
		const shareSpy = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' })
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Diagnostic')

		await act(async () => {
			findDiagnosticExportButton(renderer)?.props.onPress()
			await Promise.resolve()
			await Promise.resolve()
		})

		expect(mockExportDiagnosticLog).toHaveBeenCalledWith(2)
		expect(shareSpy).toHaveBeenCalledWith({
			message: '[2026-07-30T12:00:00.000Z] ERROR: boom',
		})
		shareSpy.mockRestore()
	})

	it('shows an error message when export fails, without throwing', async () => {
		mockExportDiagnosticLog.mockRejectedValue(new Error('export failed'))
		const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {})
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Diagnostic')

		await act(async () => {
			findDiagnosticExportButton(renderer)?.props.onPress()
			await Promise.resolve()
			await Promise.resolve()
		})

		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).toContain('Impossible d’exporter les logs de diagnostic.')
		warnSpy.mockRestore()
	})
})

// The Android battery optimization exemption, offered as a last resort. The
// visibility rule itself is pure and covered by lib/battery-optimization.test.ts; what
// this pins is the wiring: read through the provider on mount, never redirect on its own,
// and show the trade-off before the button.
describe('ProfileScreen battery optimization action', () => {
	function findBatteryButton(renderer: TestRenderer.ReactTestRenderer) {
		return renderer.root
			.findAllByType(TouchableOpacity)
			.find((node) => node.props.testID === 'battery-optimization-button')
	}

	it('offers the action on an un-exempted device, without redirecting on its own', async () => {
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Diagnostic')

		expect(mockBatteryOptimization.readStatus).toHaveBeenCalled()
		expect(findBatteryButton(renderer)).toBeDefined()
		// The vendor's "last resort" warning made concrete: opening the screen must never
		// send anyone to Android settings by itself.
		expect(mockBatteryOptimization.openSettings).not.toHaveBeenCalled()
	})

	it('explains the trade-off before the button, rather than showing a bare action', async () => {
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Diagnostic')

		const explanation = renderer.root.findAll(
			(node) => node.props?.testID === 'battery-optimization-explanation',
		)[0]
		expect(explanation).toBeDefined()
		const text = String(explanation.props.children)
		expect(text).toContain('dernier recours')
		expect(text).toContain('batterie')
	})

	it('hides the action when the app is already exempted', async () => {
		mockBatteryOptimization.readStatus.mockResolvedValue({
			available: true,
			exempt: true,
			seen: false,
			lastSeenAt: null,
		})
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Diagnostic')

		expect(findBatteryButton(renderer)).toBeUndefined()
	})

	it('does not re-propose a redirect the tester already saw and declined', async () => {
		mockBatteryOptimization.readStatus.mockResolvedValue({
			available: true,
			exempt: false,
			seen: true,
			lastSeenAt: new Date('2026-08-12T10:00:00Z'),
		})
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Diagnostic')

		expect(findBatteryButton(renderer)).toBeUndefined()
	})

	it('redirects to the system screen on an explicit press, and records it in the diagnostic log', async () => {
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Diagnostic')

		await act(async () => {
			findBatteryButton(renderer)?.props.onPress()
			await Promise.resolve()
			await Promise.resolve()
		})

		expect(mockBatteryOptimization.openSettings).toHaveBeenCalledTimes(1)
		// The redirect backgrounds the app, so it is written down before leaving.
		expect(mockLogDiagnosticEvent).toHaveBeenCalledWith(
			'info',
			expect.stringContaining('battery optimization'),
		)
	})

	it('shows an error instead of failing silently when the system screen cannot be opened', async () => {
		mockBatteryOptimization.openSettings.mockRejectedValue(new Error('no such screen'))
		const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {})
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Diagnostic')

		await act(async () => {
			findBatteryButton(renderer)?.props.onPress()
			await Promise.resolve()
			await Promise.resolve()
		})

		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).toContain('Impossible d’ouvrir le réglage système.')
		warnSpy.mockRestore()
	})
})

// The degraded-state card the ticket asks for: when notifications are denied at
// the system level, this tab says so and offers the settings shortcut — an inline card
// here, same "explain + open settings" model LocationPermissionBanner uses for position,
// but as a persistent banner rather than a card since position is read
// on every tab. This card stays inline, not in a sheet.
describe('ProfileScreen notifications permission card', () => {
	it('shows nothing while notifications are granted', async () => {
		mockState.notificationPermissionStatus = 'granted'
		const renderer = await renderProfileScreen()

		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).not.toContain('Notifications')
	})

	it('shows nothing while the permission is merely undetermined (never asked yet)', async () => {
		mockState.notificationPermissionStatus = 'not-determined'
		const renderer = await renderProfileScreen()

		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).not.toContain('Notifications')
	})

	it('shows the degraded-state card and a settings shortcut once denied', async () => {
		mockState.notificationPermissionStatus = 'denied'
		const renderer = await renderProfileScreen()

		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).toContain('Notifications')
		expect(
			renderer.root
				.findAllByType(TouchableOpacity)
				.some((node) => node.props.accessibilityLabel === 'Ouvrir les réglages'),
		).toBe(true)
	})

	it('re-reads the status when the app comes back from the system settings screen', async () => {
		mockState.notificationPermissionStatus = 'denied'
		const renderer = await renderProfileScreen()
		expect(renderer.root.findAllByType(Text).map((node) => node.props.children)).toContain(
			'Notifications',
		)

		mockState.appActive = false
		await act(async () => {
			mockState.rerender()
		})
		mockState.notificationPermissionStatus = 'granted'
		mockState.appActive = true
		await act(async () => {
			mockState.rerender()
			await Promise.resolve()
			await Promise.resolve()
		})

		expect(renderer.root.findAllByType(Text).map((node) => node.props.children)).not.toContain(
			'Notifications',
		)
	})
})

// The screen must be scrollable so the bottom cards are reachable; before this
// fix the content sat in a plain View and overflowed off-screen.
describe('ProfileScreen scrollability', () => {
	it('renders inside a ScrollView', async () => {
		const renderer = await renderProfileScreen()
		expect(renderer.root.findAllByType(ScrollView)).toHaveLength(1)
	})

	it('renders the "Journal de diagnostic" section inside the Diagnostic sheet (reachable, not clipped out of the tree)', async () => {
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Diagnostic')
		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).toContain('Journal de diagnostic')
	})

	// (needs-fixes, re-review) — the Diagnostic and Feedback sheets each wrapped
	// their own content in a second, same-axis vertical ScrollView, nested inside
	// BottomSheet's own new one — the identical defect PoiTypePickerSheet was just fixed
	// for in this same PR. Only the outer page ScrollView plus BottomSheet's own should
	// exist once one of these sheets is open; a regression back to an inner ScrollView
	// would make either count 3.
	it('opens the Diagnostic sheet with no nested ScrollView', async () => {
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Diagnostic')
		expect(renderer.root.findAllByType(ScrollView)).toHaveLength(2)
	})

	it('opens the Feedback sheet with no nested ScrollView', async () => {
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Signaler un problème')
		expect(renderer.root.findAllByType(ScrollView)).toHaveLength(2)
	})
})

// The undiscoverable route to the server picker in a tester build, where
// LoginScreen's own pill is hidden entirely (see its own comment): tapping the app
// version row VERSION_TAP_UNLOCK_COUNT times opens it. This row lives inside the
// "Diagnostic" sheet, so every test here opens that sheet first.
describe('ProfileScreen server picker version-tap gesture', () => {
	function findVersionRow(renderer: TestRenderer.ReactTestRenderer) {
		return renderer.root.findByProps({ accessibilityLabel: 'Version de l’app' })
	}

	function tapVersionRow(renderer: TestRenderer.ReactTestRenderer, times: number) {
		for (let i = 0; i < times; i += 1) {
			findVersionRow(renderer).props.onPress()
		}
	}

	// The Diagnostic sheet already opened above is itself a BottomSheet, so a
	// bare scrim-count check can no longer tell "nothing new opened" from "the
	// Diagnostic sheet is open" — this looks for the server picker's own title instead.
	it('does nothing on a handful of taps', async () => {
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Diagnostic')

		await act(async () => {
			tapVersionRow(renderer, 3)
		})

		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).not.toContain('Choisir le serveur')
	})

	it('opens the server picker after 7 taps', async () => {
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Diagnostic')

		await act(async () => {
			tapVersionRow(renderer, 7)
		})

		const values = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(values).toContain('Choisir le serveur')
	})
})

describe('ProfileScreen, dark theme', () => {
	it('paints only dark colors', async () => {
		const renderer = await renderProfileScreen('dark')
		expect(lightOnlyColors(renderer.root)).toEqual([])
		expect(paintsDarkSurface(renderer.root)).toBe(true)
	})

	it('paints the transmission detail sheet in dark colors too', async () => {
		mockState.lastReportedAt = new Date('2026-08-30T10:00:00Z')
		const renderer = await renderProfileScreen('dark')
		await openRow(renderer, 'Position transmise')
		expect(renderer.root.findAllByType(Text).map((node) => node.props.children)).toContain(
			'Fréquence',
		)
		expect(lightOnlyColors(renderer.root)).toEqual([])
	})
})
