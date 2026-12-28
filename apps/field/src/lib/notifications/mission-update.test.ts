const mockDisplayOngoingNotification = jest.fn()
const mockCancelNotification = jest.fn()

jest.mock('./notify-kit-provider', () => ({
	notifyKitProvider: {
		registerBackgroundHandler: jest.fn(),
		ensureChannel: jest.fn(),
		requestPermission: jest.fn(),
		displayNotification: jest.fn(),
		displayOngoingNotification: (...args: unknown[]) => mockDisplayOngoingNotification(...args),
		cancelNotification: (...args: unknown[]) => mockCancelNotification(...args),
		getInitialNotificationData: jest.fn(),
		onNotificationPress: jest.fn(),
	},
}))

import { Platform } from 'react-native'

import { cancelMissionNotification, updateMissionNotification } from './index'
import type { MissionNotificationView } from './mission-notification'

const update = (view: MissionNotificationView) =>
	updateMissionNotification(view, (key: string) => key, 'fr')

const STATUS_ONLY: MissionNotificationView = {
	variant: 'status-only',
	status: { label: 'Au poste', code: 'available' },
	poiName: null,
	distanceMeters: null,
	progressPercent: null,
	arrivedLocally: false,
	target: 'Me',
	lastReportedAtMs: 1_700_000_000_000,
	// These tests are about the cadence gate, not the content; a named
	// Operation keeps them on the ordinary path.
	operationName: 'Opération Test',
}

// Every test starts from a clean slate: the gate keeps module state (what is
// currently on screen), so a previous test's render would otherwise be seen as "already
// displayed" by the next one.
async function resetDisplayedState() {
	await cancelMissionNotification()
	jest.clearAllMocks()
}

describe('updateMissionNotification cadence gate', () => {
	const originalOS = Platform.OS

	afterEach(() => {
		// biome-ignore lint/suspicious/noExplicitAny: Platform.OS is readonly in types only
		;(Platform as any).OS = originalOS
	})

	beforeEach(async () => {
		jest.clearAllMocks()
		await resetDisplayedState()
	})

	it('pushes the first render', async () => {
		await update(STATUS_ONLY)
		expect(mockDisplayOngoingNotification).toHaveBeenCalledTimes(1)
		// The title is now the Operation identity line and the status moved into
		// the body, alongside the transmission line. (`t` is identity here, so the keys
		// come back raw.)
		expect(mockDisplayOngoingNotification).toHaveBeenCalledWith(
			expect.objectContaining({
				title: 'field.notifications.mission.identity',
				body: 'Au poste · field.notifications.mission.transmittedAt',
			}),
		)
	})

	it('drops a repeat whose rendered content is identical', async () => {
		await update(STATUS_ONLY)
		await update({ ...STATUS_ONLY })
		await update({ ...STATUS_ONLY })
		expect(mockDisplayOngoingNotification).toHaveBeenCalledTimes(1)
	})

	// The concrete scenario: a stationary user on a 15s poll plus a GPS fix
	// stream. Only `distanceMeters` moves, and with no destination it is not even
	// rendered — none of it should reach the OS.
	it('drops repeated status-only renders regardless of GPS churn', async () => {
		await update(STATUS_ONLY)
		for (const distanceMeters of [null, null, null]) {
			await update({ ...STATUS_ONLY, distanceMeters })
		}
		expect(mockDisplayOngoingNotification).toHaveBeenCalledTimes(1)
	})

	it('pushes again once the status changes', async () => {
		await update(STATUS_ONLY)
		await update({ ...STATUS_ONLY, status: { label: 'Indisponible', code: 'unavailable' } })
		expect(mockDisplayOngoingNotification).toHaveBeenCalledTimes(2)
	})

	it('ignores a moved report time on iOS but re-bases the chronometer on Android', async () => {
		// biome-ignore lint/suspicious/noExplicitAny: Platform.OS is readonly in types only
		;(Platform as any).OS = 'ios'
		await update(STATUS_ONLY)
		await update({ ...STATUS_ONLY, lastReportedAtMs: 1_700_000_060_000 })
		expect(mockDisplayOngoingNotification).toHaveBeenCalledTimes(1)

		await resetDisplayedState()

		// biome-ignore lint/suspicious/noExplicitAny: Platform.OS is readonly in types only
		;(Platform as any).OS = 'android'
		await update(STATUS_ONLY)
		await update({ ...STATUS_ONLY, lastReportedAtMs: 1_700_000_060_000 })
		expect(mockDisplayOngoingNotification).toHaveBeenCalledTimes(2)
	})

	it('cancels on the none variant and rebuilds from scratch afterwards', async () => {
		await update(STATUS_ONLY)
		expect(mockDisplayOngoingNotification).toHaveBeenCalledTimes(1)

		await update({ ...STATUS_ONLY, variant: 'none' })
		expect(mockCancelNotification).toHaveBeenCalledWith('mission-status')

		// The very same content must be pushed again — nothing is on screen any more,
		// so "unchanged since last time" must not suppress it.
		await update(STATUS_ONLY)
		expect(mockDisplayOngoingNotification).toHaveBeenCalledTimes(2)
	})
})
