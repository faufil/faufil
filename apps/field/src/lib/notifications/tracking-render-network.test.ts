import { createI18nInstance } from '@faufil/i18n'

import { Platform } from 'react-native'

import type { MissionNotificationView } from './mission-notification'

// What the phone shows, as the fake provider leaves it: the body of our notification, or null.
let mockScreen: string | null = null
const mockDisplay = jest.fn(async (params: { body: string }) => {
	mockScreen = params.body
	return true
})
const mockCancel = jest.fn(async (..._args: unknown[]) => {
	mockScreen = null
	return true
})
const mockReadConnectivity = jest.fn(async (..._args: unknown[]) => ({ online: true }))
const mockLog = jest.fn()

jest.mock('../location/service-notification', () => ({
	applyServiceNotification: async () => true,
}))
jest.mock('../connectivity', () => ({
	readConnectivity: (...args: unknown[]) => mockReadConnectivity(...args),
}))
jest.mock('../solo-outing-store', () => ({ loadSoloOuting: async () => null }))
jest.mock('../diagnostic-log', () => ({
	logDiagnosticEvent: (...args: unknown[]) => mockLog(...args),
}))
jest.mock('./index', () => ({
	MISSION_NOTIFICATION_CHANNEL_ID: 'mission',
	cancelMissionNotification: () => mockCancel(),
	updateMissionNotification: async () => {},
	notificationProvider: {
		displayOngoingNotification: (params: { body: string }) => mockDisplay(params),
		cancelNotification: (...args: unknown[]) => mockCancel(...args),
	},
}))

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
const at = (hours: number, minutes: number, seconds = 0) =>
	new Date(2026, 11, 27, hours, minutes, seconds)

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

const OFFLINE_SINCE_1440 = 'Sans réseau depuis 14:40. Vos positions partiront au retour du réseau.'

const previousOS = Platform.OS
beforeEach(() => {
	Platform.OS = 'android'
	jest.useFakeTimers()
	jest.setSystemTime(at(14, 40))
	jest.clearAllMocks()
	mockScreen = null
	// Android, asked again, agrees with what the caller heard.
	mockReadConnectivity.mockResolvedValue({ online: false })
})
afterEach(() => {
	jest.useRealTimers()
})
afterAll(() => {
	Platform.OS = previousOS
})

type Render = ReturnType<typeof load>['renderTrackingNotifications']

// Offline at 14:40, still offline 20 s later: « Sans réseau » is on screen.
async function showOffline(render: Render, view = REST) {
	await render(view, 'op-1', t, 'fr', { online: false, now: at(14, 40) })
	await render(view, 'op-1', t, 'fr', { online: false, now: at(14, 40, 20) })
}

describe('« Sans réseau » on Android', () => {
	it('offline then online, with a display slower than the removal, leaves nothing', async () => {
		const { renderTrackingNotifications: render } = load()
		await render(REST, 'op-1', t, 'fr', { online: false, now: at(14, 40) })
		let finishDisplay: () => void = () => {}
		mockDisplay.mockImplementationOnce(
			(params) =>
				new Promise((resolve) => {
					finishDisplay = () => {
						mockScreen = params.body
						resolve(true)
					}
				}),
		)
		const offline = render(REST, 'op-1', t, 'fr', { online: false, now: at(14, 40, 20) })
		await jest.advanceTimersByTimeAsync(0)
		const online = render(REST, 'op-1', t, 'fr', { online: true, now: at(14, 40, 21) })
		await jest.advanceTimersByTimeAsync(0)
		finishDisplay()
		await Promise.all([offline, online])

		expect(mockDisplay).toHaveBeenCalledTimes(1)
		expect(mockScreen).toBeNull()
	})

	it('online then offline leaves the message, with the time the network went', async () => {
		const { renderTrackingNotifications: render } = load()
		await render(REST, 'op-1', t, 'fr', { online: true, now: at(14, 39) })
		await showOffline(render)
		expect(mockScreen).toBe(OFFLINE_SINCE_1440)
		expect(mockLog).toHaveBeenCalledWith('info', '[notifications] offline notice shown')
	})

	it('tries a failed removal again at the next render', async () => {
		const { renderTrackingNotifications: render } = load()
		await showOffline(render)
		mockCancel.mockResolvedValueOnce(false)
		await render(REST, 'op-1', t, 'fr', { online: true, now: at(14, 41) })
		expect(mockLog).toHaveBeenCalledWith(
			'warn',
			'[notifications] offline notice removed: failed, retried next render',
		)
		await render(REST, 'op-1', t, 'fr', { online: true, now: at(14, 42) })
		expect(mockScreen).toBeNull()
		expect(mockLog).toHaveBeenCalledWith('info', '[notifications] offline notice removed')
	})

	it('a position accepted after the network went removes the message', async () => {
		const { renderTrackingNotifications: render } = load()
		await showOffline(render)
		const sent = { ...REST, lastReportedAtMs: at(14, 45).getTime() }
		// NetInfo still says offline: the accepted position wins.
		await render(sent, 'op-1', t, 'fr', { online: false, now: at(14, 45) })
		expect(mockScreen).toBeNull()
	})

	it('back in the foreground online, removes a message left on screen', async () => {
		const { renderTrackingNotifications: render, distrustTrackingNotifications } = load()
		await render(REST, 'op-1', t, 'fr', { online: true, now: at(14, 39) })
		// Left there by a removal this context believes done.
		mockScreen = OFFLINE_SINCE_1440
		distrustTrackingNotifications()
		await render(REST, 'op-1', t, 'fr', { online: true, now: at(14, 50) })
		expect(mockScreen).toBeNull()
	})

	it('back in the foreground, asks Android again before showing it', async () => {
		const { renderTrackingNotifications: render, distrustTrackingNotifications } = load()
		await showOffline(render)
		mockReadConnectivity.mockClear()
		mockReadConnectivity.mockResolvedValue({ online: true })
		distrustTrackingNotifications()
		await render(REST, 'op-1', t, 'fr', { online: false, now: at(14, 50) })
		expect(mockReadConnectivity).toHaveBeenCalledWith({ refresh: true })
		expect(mockScreen).toBeNull()
	})

	it('an outage under 15 seconds shows nothing', async () => {
		const { renderTrackingNotifications: render } = load()
		await render(REST, 'op-1', t, 'fr', { online: false, now: at(14, 40) })
		jest.setSystemTime(at(14, 40, 10))
		await render(REST, 'op-1', t, 'fr', { online: true, now: at(14, 40, 10) })
		await jest.advanceTimersByTimeAsync(30_000)
		expect(mockDisplay).not.toHaveBeenCalled()
	})

	it('after 15 seconds offline, shows it without waiting for another render', async () => {
		const { renderTrackingNotifications: render } = load()
		await render(REST, 'op-1', t, 'fr', { online: false, now: at(14, 40) })
		expect(mockDisplay).not.toHaveBeenCalled()
		await jest.advanceTimersByTimeAsync(15_000)
		expect(mockReadConnectivity).toHaveBeenCalledWith({ refresh: true })
		expect(mockScreen).toBe(OFFLINE_SINCE_1440)
	})

	it('shows nothing when Android, asked again, says the network is there', async () => {
		const { renderTrackingNotifications: render } = load()
		mockReadConnectivity.mockResolvedValue({ online: true })
		await showOffline(render)
		expect(mockDisplay).not.toHaveBeenCalled()
	})

	it('en route: the destination stays, only the network mention changes', async () => {
		const { renderTrackingNotifications: render } = load()
		await showOffline(render, EN_ROUTE)
		expect(mockDisplay).toHaveBeenLastCalledWith(
			expect.objectContaining({
				title: 'Refuge des Crêtes',
				body: '1,2 km · sans réseau depuis 14:40',
			}),
		)
		await render(EN_ROUTE, 'op-1', t, 'fr', { online: true, now: at(14, 41) })
		expect(mockDisplay).toHaveBeenLastCalledWith(
			expect.objectContaining({
				title: 'Refuge des Crêtes',
				body: '1,2 km · position transmise à 14:31',
			}),
		)
	})

	it('tracking stopped: removes it and forgets the outage', async () => {
		const { renderTrackingNotifications: render, cancelTrackingNotifications } = load()
		await showOffline(render)
		await cancelTrackingNotifications()
		expect(mockScreen).toBeNull()
		await render(REST, 'op-1', t, 'fr', { online: false, now: at(14, 50) })
		expect(mockScreen).toBeNull()
	})
})
