import { createElement } from 'react'
import { AppState } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { LocationReading } from '../lib/location/types'
import {
	notificationKeySeenBefore,
	resetShownNotificationKeysForTests,
} from '../lib/notifications/shown-notification-keys'
import type { MainTabParamList } from '../navigation'
import { useResponderAlertNotifications } from './useResponderAlertNotifications'
import type { ResponderAlert } from './useResponderAlerts'

const mockDisplayAlert = jest.fn((_content: Record<string, unknown>) => Promise.resolve())

jest.mock('../lib/notifications', () => ({
	ensureFamilyNotificationChannels: () => Promise.resolve(),
	displayFamilyNotification: (content: Record<string, unknown>) => mockDisplayAlert(content),
}))

const mockScheduleSosReminder = jest.fn((_sos: Record<string, unknown>) => Promise.resolve())
const mockSettle = jest.fn((_alertId: string) => Promise.resolve())
jest.mock('../lib/notifications/alert-follow-up', () => ({
	scheduleSosReminder: (sos: Record<string, unknown>) => mockScheduleSosReminder(sos),
	settleAlertNotification: (alertId: string) => mockSettle(alertId),
}))

jest.mock('./useFieldSession', () => ({
	useFieldSession: () => ({ session: { user: { id: 'user-me' } } }),
}))

Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true })

function alert(overrides: Partial<ResponderAlert> = {}): ResponderAlert {
	return {
		id: 'a1',
		operationId: 'op-1',
		assetId: 'asset-1',
		assetName: 'Binôme Laval',
		userId: 'someone-else',
		userName: 'Camille',
		cause: 'sos',
		state: 'open',
		openedAt: '2026-12-23T10:00:00Z',
		acknowledgedAt: null,
		acknowledgedBy: null,
		acknowledgedByName: null,
		closedAt: null,
		closedBy: null,
		closeReason: null,
		escalatedAt: null,
		lastLat: 45.1,
		lastLon: 5.7,
		lastCapturedAt: null,
		lastBatteryLevel: null,
		soloOutingId: null,
		...overrides,
	} as ResponderAlert
}

type ProbeProps = { alerts: ResponderAlert[]; activeTab: keyof MainTabParamList }
function Probe(props: ProbeProps & { lastReading?: LocationReading }) {
	useResponderAlertNotifications(props)
	return null
}

async function render(
	alerts: ResponderAlert[],
	activeTab: ProbeProps['activeTab'] = 'Map',
	lastReading?: LocationReading,
) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(createElement(Probe, { alerts, activeTab, lastReading }))
	})
	return {
		update: async (next: ResponderAlert[], tab: keyof MainTabParamList = activeTab) => {
			await act(async () => {
				renderer.update(createElement(Probe, { alerts: next, activeTab: tab }))
			})
		},
	}
}

beforeEach(() => {
	resetShownNotificationKeysForTests()
	jest.clearAllMocks()
})

describe('useResponderAlertNotifications', () => {
	it('rings once for a new SOS, critical, opening the Alertes tab by a stable id', async () => {
		const probe = await render([])
		await probe.update([alert()])
		await probe.update([alert()])

		expect(mockDisplayAlert).toHaveBeenCalledTimes(1)
		expect(mockDisplayAlert).toHaveBeenCalledWith({
			id: 'alert-a1',
			// The buttons, with what they act on.
			data: { target: 'Alerts', operationId: expect.any(String), alertId: 'a1' },
			category: 'alert',
			buttons: [
				{ id: 'acknowledge', title: 'field.notifications.actions.acknowledge' },
				{ id: 'map', title: 'field.notifications.actions.map' },
			],
			title: 'field.alerts.causeSos · Camille',
			body: 'Binôme Laval',
			family: 'sos',
			badge: { clock: true },
		})
	})

	// The text names the person, as the push does, and never gives coordinates.
	it('says how far the SOS is from this phone, never where it is', async () => {
		await render([alert()], 'Map', { lat: 45.11, lon: 5.7 } as LocationReading)

		expect(JSON.stringify(mockDisplayAlert.mock.calls)).not.toContain('45.1')
		expect(mockDisplayAlert).toHaveBeenCalledWith(
			expect.objectContaining({ body: 'Binôme Laval · field.notifications.content.fromYou' }),
		)
	})

	it('rings once more when the Alerte escalates', async () => {
		const probe = await render([alert()])
		await probe.update([alert({ escalatedAt: '2026-12-23T10:10:00Z' })])

		expect(mockDisplayAlert).toHaveBeenCalledTimes(2)
		// Under the opening's id: it replaces the opening and still rings.
		expect(mockDisplayAlert).toHaveBeenLastCalledWith(
			expect.objectContaining({
				id: 'alert-a1',
				body: 'field.notifications.content.unhandledFor',
			}),
		)
	})

	// The SOS rings once more after 2 minutes unless taken in charge.
	it('schedules the second ring of an SOS, not of an Urgent', async () => {
		await render([alert(), alert({ id: 'a2', cause: 'check_in_missed' })])

		expect(mockScheduleSosReminder).toHaveBeenCalledTimes(1)
		expect(mockScheduleSosReminder).toHaveBeenCalledWith(
			expect.objectContaining({ alertId: 'a1', family: 'sos' }),
		)
	})

	// Another Responsable took it in charge: it stops ringing and says so, in silence.
	it('shows the taking in charge of an Alerte it rang for, under the same id', async () => {
		const probe = await render([alert()])
		await probe.update([alert({ state: 'acknowledged' })])
		await probe.update([alert({ state: 'acknowledged' })])

		expect(mockSettle).toHaveBeenCalledTimes(1)
		expect(mockSettle).toHaveBeenCalledWith('a1')
		expect(mockDisplayAlert).toHaveBeenCalledTimes(2)
		expect(mockDisplayAlert).toHaveBeenLastCalledWith(
			expect.objectContaining({
				id: 'alert-a1',
				family: 'information',
				title: 'field.notifications.push.sosAcknowledged.title',
			}),
		)
	})

	it('shows nothing more once the push already told the taking in charge', async () => {
		const probe = await render([alert()])
		notificationKeySeenBefore('alert-a1-acknowledged')
		await probe.update([alert({ state: 'acknowledged' })])

		expect(mockSettle).toHaveBeenCalledWith('a1')
		expect(mockDisplayAlert).toHaveBeenCalledTimes(1)
	})

	it('does not ring for an Alerte taken in charge or closed', async () => {
		await render([alert({ id: 'a1', state: 'acknowledged' }), alert({ id: 'a2', state: 'closed' })])

		expect(mockDisplayAlert).not.toHaveBeenCalled()
	})

	it('sends a missed Check-in as Urgent', async () => {
		await render([alert({ cause: 'check_in_missed' })])

		expect(mockDisplayAlert).toHaveBeenCalledWith(expect.objectContaining({ family: 'urgent' }))
	})

	it('sends Batterie faible as an ordinary notification', async () => {
		await render([alert({ cause: 'battery_low' })])

		expect(mockDisplayAlert).toHaveBeenCalledWith(
			expect.objectContaining({ family: 'information' }),
		)
	})

	it("does not ring for the caller's own Alerte", async () => {
		await render([alert({ userId: 'user-me' })])

		expect(mockDisplayAlert).not.toHaveBeenCalled()
	})

	it('does not ring while the Alertes tab is on screen', async () => {
		await render([alert()], 'Alerts')

		expect(mockDisplayAlert).not.toHaveBeenCalled()
	})

	it('a plain crew member (no Alertes, canRespond false) gets nothing', async () => {
		await render([])

		expect(mockDisplayAlert).not.toHaveBeenCalled()
	})
})
