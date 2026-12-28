// A stand-in for Android's channel store: `bypassDnd` is kept only when asked for with access
// granted at creation, and never changes afterwards.
type Channel = { id: string; name: string; bypassDnd: boolean; blocked?: boolean; sound?: string }
const mockChannels = new Map<string, Channel>()
let mockGranted = false
let mockShownOn: string[] = []

jest.mock('react-native-notify-kit', () => ({
	__esModule: true,
	default: {
		getChannel: async (id: string) => mockChannels.get(id) ?? null,
		createChannel: async ({ id, name, importance }: Channel & { importance: number }) => {
			mockChannels.set(id, {
				id,
				name,
				bypassDnd: false,
				sound: 'default',
				blocked: importance === 0,
			})
			return id
		},
		deleteChannel: async (id: string) => mockChannels.delete(id),
		getTriggerNotifications: async () => [],
		getDisplayedNotifications: async () =>
			mockShownOn.map((channelId) => ({ notification: { android: { channelId } } })),
	},
	AndroidImportance: { HIGH: 4, NONE: 0 },
}))

import { NativeModules } from 'react-native'

import {
	CRITICAL_FAMILY_CHANNELS,
	ensureCriticalFamilyChannels,
	syncCriticalFamilyChannel,
} from './critical-family-channel'

const ensureAlarmChannel = jest.fn(
	async (
		id: string,
		name: string,
		sound: string,
		_vibration: number[],
		bypassDnd: boolean,
		switchedOff: boolean,
	) => {
		const existing = mockChannels.get(id)
		mockChannels.set(id, {
			id,
			name,
			sound,
			bypassDnd: existing?.bypassDnd ?? (bypassDnd && mockGranted),
			blocked: existing?.blocked ?? switchedOff,
		})
		return true
	},
)

const NAMES = { sos: 'SOS', urgent: 'Urgent' }
const { sos, urgent } = CRITICAL_FAMILY_CHANNELS

function setChannel(id: string, extra: Partial<Channel> = {}) {
	mockChannels.set(id, { id, name: 'Alertes et messages urgents', bypassDnd: false, ...extra })
}

describe('SOS and Urgent channels', () => {
	beforeEach(() => {
		mockChannels.clear()
		mockGranted = false
		mockShownOn = []
		ensureAlarmChannel.mockClear()
		;(NativeModules as Record<string, unknown>).NavisDnd = {
			isAccessGranted: async () => mockGranted,
		}
		;(NativeModules as Record<string, unknown>).NavisNotification = { ensureAlarmChannel }
	})

	it('creates one alarm channel per family, each with its sound', async () => {
		await ensureCriticalFamilyChannels(NAMES)
		expect(ensureAlarmChannel.mock.calls.map(([id, name, sound]) => [id, name, sound])).toEqual([
			[sos.plain, 'SOS', 'faufil_sos'],
			[urgent.plain, 'Urgent', 'faufil_urgent'],
		])
	})

	it('vibrates long for an SOS and three times for Urgent', async () => {
		await ensureCriticalFamilyChannels(NAMES)
		const [sosVibration, urgentVibration] = ensureAlarmChannel.mock.calls.map(([, , , v]) => v)
		expect(sosVibration.filter((_, i) => i % 2 === 1).every((ms) => ms >= 1000)).toBe(true)
		expect(urgentVibration.filter((_, i) => i % 2 === 1)).toHaveLength(3)
	})

	it('moves to the bypass id once access is granted, keeping the name', async () => {
		await ensureCriticalFamilyChannels(NAMES)
		mockGranted = true
		await expect(syncCriticalFamilyChannel('sos')).resolves.toEqual({
			id: sos.bypass,
			bypassDnd: true,
			accessGranted: true,
		})
		expect(mockChannels.get(sos.bypass)?.name).toBe('SOS')
	})

	it('then retires the plain twin and keeps the bypass one', async () => {
		await ensureCriticalFamilyChannels(NAMES)
		mockGranted = true
		await ensureCriticalFamilyChannels(NAMES)
		expect([...mockChannels.keys()].sort()).toEqual([sos.bypass, urgent.bypass].sort())
	})

	it('leaves no replaced channel in the settings after an update', async () => {
		setChannel('alerts-critical-v4', { bypassDnd: true })
		setChannel('alerts-critical-v3')
		await ensureCriticalFamilyChannels(NAMES)
		expect([...mockChannels.keys()].sort()).toEqual([sos.plain, urgent.plain].sort())
	})

	it('keeps a replaced channel while a notification posted on it still shows', async () => {
		setChannel('alerts-critical-v4')
		mockShownOn = ['alerts-critical-v4']
		await ensureCriticalFamilyChannels(NAMES)
		expect(mockChannels.has('alerts-critical-v4')).toBe(true)
		mockShownOn = []
		await ensureCriticalFamilyChannels(NAMES)
		expect(mockChannels.has('alerts-critical-v4')).toBe(false)
	})

	it('moves a switched-off channel under the family names, still switched off', async () => {
		setChannel('alerts-critical-v4', { blocked: true })
		await ensureCriticalFamilyChannels(NAMES)
		expect([...mockChannels.keys()].sort()).toEqual([sos.plain, urgent.plain].sort())
		expect(mockChannels.get(sos.plain)).toMatchObject({ name: 'SOS', blocked: true })
		expect(mockChannels.get(urgent.plain)).toMatchObject({ name: 'Urgent', blocked: true })
		await expect(syncCriticalFamilyChannel('urgent')).resolves.toMatchObject({
			id: urgent.plain,
			bypassDnd: false,
		})
	})

	it('creates the switched-off copy without "Do Not Disturb" access, even when granted', async () => {
		mockGranted = true
		setChannel('alerts-critical-v4', { blocked: true })
		await ensureCriticalFamilyChannels(NAMES)
		expect(mockChannels.has(sos.bypass)).toBe(false)
		expect(mockChannels.get(sos.plain)?.blocked).toBe(true)
	})

	it('does not make a switched-off family ring once access is granted', async () => {
		await ensureCriticalFamilyChannels(NAMES)
		mockChannels.set(sos.plain, { ...(mockChannels.get(sos.plain) as Channel), blocked: true })
		mockGranted = true
		await expect(syncCriticalFamilyChannel('sos')).resolves.toMatchObject({ id: sos.plain })
		expect(mockChannels.has(sos.bypass)).toBe(false)
	})

	it('does not count a channel the person switched off as piercing', async () => {
		mockGranted = true
		mockChannels.set(sos.bypass, { id: sos.bypass, name: 'SOS', bypassDnd: true, blocked: true })
		expect((await syncCriticalFamilyChannel('sos')).bypassDnd).toBe(false)
	})

	it('survives two concurrent repairs', async () => {
		await ensureCriticalFamilyChannels(NAMES)
		mockGranted = true
		const [a, b] = await Promise.all([
			syncCriticalFamilyChannel('sos'),
			syncCriticalFamilyChannel('sos'),
		])
		expect([a.id, b.id]).toEqual([sos.bypass, sos.bypass])
	})

	it('names a channel created by a push, app closed, without a caller name', async () => {
		await syncCriticalFamilyChannel('urgent')
		expect(mockChannels.get(urgent.plain)?.name).toBe('Urgent')
	})

	it('still creates a sounding channel without the native module', async () => {
		;(NativeModules as Record<string, unknown>).NavisNotification = undefined
		await expect(syncCriticalFamilyChannel('sos', 'SOS')).resolves.toMatchObject({
			id: sos.plain,
		})
		expect(mockChannels.get(sos.plain)?.sound).toBe('default')
	})

	it('says it cannot tell without the access module', async () => {
		;(NativeModules as Record<string, unknown>).NavisDnd = undefined
		expect((await syncCriticalFamilyChannel('sos', 'SOS')).accessGranted).toBeNull()
	})
})
