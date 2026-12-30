import { createI18nInstance } from '@faufil/i18n'

import { Platform } from 'react-native'

import type { MissionNotificationView } from './mission-notification'

const mockApplyServiceNotification = jest.fn(async (..._args: unknown[]) => true)
jest.mock('../location/service-notification', () => ({
	applyServiceNotification: (...args: unknown[]) => mockApplyServiceNotification(...args),
}))
const mockReadConnectivity = jest.fn(async () => ({ online: true }))
jest.mock('../connectivity', () => ({ readConnectivity: () => mockReadConnectivity() }))
const mockLoadSoloOuting = jest.fn(async (..._args: unknown[]): Promise<unknown> => null)
jest.mock('../solo-outing-store', () => ({
	loadSoloOuting: (...args: unknown[]) => mockLoadSoloOuting(...args),
}))
const mockDisplay = jest.fn(async (..._args: unknown[]) => true)
const mockCancel = jest.fn(async (..._args: unknown[]) => true)
const mockUpdateMission = jest.fn(async (..._args: unknown[]) => {})
jest.mock('./index', () => ({
	MISSION_NOTIFICATION_CHANNEL_ID: 'mission',
	cancelMissionNotification: async () => {},
	updateMissionNotification: (...args: unknown[]) => mockUpdateMission(...args),
	notificationProvider: {
		displayOngoingNotification: (...args: unknown[]) => mockDisplay(...args),
		cancelNotification: (...args: unknown[]) => mockCancel(...args),
	},
}))

// A fresh module per test: what was last pushed is module state.
function load() {
	let mod: typeof import('./tracking-render') | undefined
	jest.isolateModules(() => {
		mod = require('./tracking-render')
	})
	if (!mod) throw new Error('tracking-render did not load')
	return mod
}

const i18n = createI18nInstance('fr')
const t = (key: string, options?: Record<string, unknown>) => i18n.t(key, options)
const at = (hours: number, minutes: number) => new Date(2026, 11, 27, hours, minutes)

const REST: MissionNotificationView = {
	variant: 'status-only',
	status: { label: null, code: 'available' },
	poiName: null,
	distanceMeters: null,
	progressPercent: null,
	arrivedLocally: false,
	target: 'Me',
	lastReportedAtMs: at(14, 31).getTime(),
	operationName: 'Veille du massif',
}

const EN_ROUTE: MissionNotificationView = {
	...REST,
	variant: 'mission',
	poiName: 'Refuge des Crêtes',
	distanceMeters: 1200,
	progressPercent: 65,
	target: 'Map',
}

const previousOS = Platform.OS
beforeEach(() => {
	Platform.OS = 'android'
	jest.clearAllMocks()
	mockReadConnectivity.mockResolvedValue({ online: true })
	mockLoadSoloOuting.mockResolvedValue(null)
	mockApplyServiceNotification.mockResolvedValue(true)
})
afterAll(() => {
	Platform.OS = previousOS
})

describe('renderTrackingNotifications on Android', () => {
	it('at rest: the SDK notification carries the text and ours is removed, once', async () => {
		const { renderTrackingNotifications } = load()
		await renderTrackingNotifications(REST, 'op-1', t, 'fr')
		await renderTrackingNotifications(REST, 'op-1', t, 'fr')

		expect(mockApplyServiceNotification).toHaveBeenCalledTimes(1)
		expect(mockApplyServiceNotification).toHaveBeenCalledWith({
			title: 'Veille du massif',
			text: 'Disponible · position transmise à 14:31',
		})
		// The first render removes what an earlier version showed at rest, then stays quiet.
		expect(mockCancel).toHaveBeenCalledTimes(1)
		expect(mockDisplay).not.toHaveBeenCalled()
	})

	it('en route: our notification with the bar and the destination badge', async () => {
		const { renderTrackingNotifications } = load()
		await renderTrackingNotifications(EN_ROUTE, 'op-1', t, 'fr')

		expect(mockDisplay).toHaveBeenCalledWith({
			id: 'mission-status',
			title: 'Refuge des Crêtes',
			body: '1,2 km · position transmise à 14:31',
			channelId: 'mission',
			progress: { max: 100, current: 65 },
			largeIcon: 'notification_badge_destination',
			data: { operationId: 'op-1', target: 'Map' },
			buttons: [
				{ id: 'arrived', title: 'Je suis arrivé' },
				{ id: 'route', title: 'Itinéraire' },
			],
			category: 'en-route',
		})
	})

	it('sends the SDK text again after a failed setConfig', async () => {
		const { renderTrackingNotifications } = load()
		mockApplyServiceNotification.mockResolvedValueOnce(false)
		await renderTrackingNotifications(REST, 'op-1', t, 'fr')
		await renderTrackingNotifications(REST, 'op-1', t, 'fr')
		expect(mockApplyServiceNotification).toHaveBeenCalledTimes(2)
	})

	it('without network for 15 s or more: keeps the time it first saw the network gone', async () => {
		const { renderTrackingNotifications } = load()
		mockReadConnectivity.mockResolvedValue({ online: false })
		await renderTrackingNotifications(REST, 'op-1', t, 'fr', { now: at(14, 40) })
		await renderTrackingNotifications(REST, 'op-1', t, 'fr', { now: at(14, 48) })

		expect(mockDisplay).toHaveBeenCalledTimes(1)
		expect(mockDisplay).toHaveBeenCalledWith(
			expect.objectContaining({
				body: 'Sans réseau depuis 14:40. Vos positions partiront au retour du réseau.',
				largeIcon: 'notification_badge_offline',
			}),
		)

		// Back online: our notification goes (the first render, still waiting, removed it too).
		await renderTrackingNotifications(REST, 'op-1', t, 'fr', { online: true, now: at(14, 50) })
		expect(mockCancel).toHaveBeenCalledTimes(2)
	})

	it('Sortie en solo: the next Check-in from the copy the phone keeps', async () => {
		const { renderTrackingNotifications } = load()
		mockLoadSoloOuting.mockResolvedValue({
			id: 'solo-1',
			plannedEndAt: at(18, 0).toISOString(),
			checkInIntervalMinutes: 60,
			graceMinutes: 10,
			nextCheckInDueAt: at(15, 10).toISOString(),
			noNetworkUntil: null,
			lastCheckInAt: null,
		})
		await renderTrackingNotifications(REST, 'op-1', t, 'fr')

		expect(mockLoadSoloOuting).toHaveBeenCalledWith('op-1')
		expect(mockDisplay).toHaveBeenCalledWith(
			expect.objectContaining({ title: 'Sortie en solo', body: 'Prochain Check-in à 15:10' }),
		)
	})

	it('nothing acquired: our notification goes and the SDK is left alone', async () => {
		const { renderTrackingNotifications } = load()
		await renderTrackingNotifications({ ...REST, variant: 'none' }, 'op-1', t, 'fr')
		expect(mockApplyServiceNotification).not.toHaveBeenCalled()
		expect(mockCancel).toHaveBeenCalledTimes(1)
	})

	it('after a stop, the next start pushes everything again', async () => {
		const { renderTrackingNotifications, cancelTrackingNotifications } = load()
		await renderTrackingNotifications(REST, 'op-1', t, 'fr')
		await cancelTrackingNotifications()
		await renderTrackingNotifications(REST, 'op-1', t, 'fr')
		expect(mockApplyServiceNotification).toHaveBeenCalledTimes(2)
	})
})

describe('renderTrackingNotifications on iPhone', () => {
	it('keeps the notification it had', async () => {
		Platform.OS = 'ios'
		const { renderTrackingNotifications } = load()
		await renderTrackingNotifications(REST, 'op-1', t, 'fr')

		// At rest, no button.
		expect(mockUpdateMission).toHaveBeenCalledWith(REST, t, 'fr', { data: {} })
		expect(mockApplyServiceNotification).not.toHaveBeenCalled()
		expect(mockDisplay).not.toHaveBeenCalled()
	})
})
