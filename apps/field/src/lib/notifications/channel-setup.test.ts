// A stand-in for Android's channel store: what notify-kit was asked to create, what
// the person switched off, and which channels a pending trigger still names.
type Channel = {
	id: string
	name: string
	importance: number
	sound?: string
	vibration?: boolean
	vibrationPattern?: number[]
	blocked?: boolean
}
const mockChannels = new Map<string, Channel>()
const mockDeleted: string[] = []
let mockPendingOn: string[] = []

jest.mock('react-native-notify-kit', () => ({
	__esModule: true,
	default: {
		getChannel: async (id: string) => mockChannels.get(id) ?? null,
		createChannel: async (channel: Channel) => {
			// Created at importance NONE, a channel starts switched off.
			const blocked = mockChannels.get(channel.id)?.blocked ?? channel.importance === 0
			mockChannels.set(channel.id, { ...channel, blocked })
			return channel.id
		},
		// Android ignores the deletion of a channel that doesn't exist.
		deleteChannel: async (id: string) => {
			if (mockChannels.delete(id)) mockDeleted.push(id)
		},
		getTriggerNotifications: async () =>
			mockPendingOn.map((channelId) => ({ notification: { android: { channelId } } })),
		getDisplayedNotifications: async () => [],
	},
	AlarmType: {},
	AndroidCategory: {},
	AuthorizationStatus: {},
	EventType: {},
	TriggerType: {},
	AndroidImportance: { HIGH: 4, LOW: 2, NONE: 0 },
}))

import { NativeModules, Platform } from 'react-native'

import { CRITICAL_FAMILY_CHANNELS } from './critical-family-channel'
import {
	MISSION_NOTIFICATION_CHANNEL_ID,
	ensureFamilyNotificationChannels,
	ensureMissionNotificationChannel,
	familyChannelId,
} from './index'
import { SOLO_REMINDER_CHANNEL_ID, ensureSoloOutingChannels } from './solo-outing'

const t = (key: string) => key

async function ensureAll(): Promise<void> {
	await ensureFamilyNotificationChannels(t)
	await ensureMissionNotificationChannel(t)
	await ensureSoloOutingChannels(t)
}

// The channels each family replaces, the solo reminder's too.
const REPLACED = {
	[familyChannelId('message')]: ['messages-v2', 'messages'],
	[familyChannelId('destination')]: ['poi-arrival-v2', 'poi-arrival'],
	[familyChannelId('information')]: ['alerts-v2', 'alerts'],
	[SOLO_REMINDER_CHANNEL_ID]: ['solo-reminder'],
}
// New, replaces nothing.
const NEXT_POINT_ID = 'family-next-point'
const NEW_IDS = Object.keys(REPLACED)
const OLD_IDS = Object.values(REPLACED).flat()
const CRITICAL_IDS = [CRITICAL_FAMILY_CHANNELS.sos.plain, CRITICAL_FAMILY_CHANNELS.urgent.plain]

function seedOld(overrides: Partial<Channel> = {}): void {
	for (const id of OLD_IDS) mockChannels.set(id, { id, name: id, importance: 4, ...overrides })
}

describe('Android channels, one per family', () => {
	const previous = Platform.OS

	beforeEach(() => {
		mockChannels.clear()
		mockDeleted.length = 0
		mockPendingOn = []
		Platform.OS = 'android'
		NativeModules.NavisAlarmChannel = { ensure: async () => 'solo-alarm-v2', channelId: jest.fn() }
		NativeModules.NavisDnd = { isAccessGranted: async () => false }
		NativeModules.NavisNotification = {
			ensureAlarmChannel: async (
				id: string,
				name: string,
				sound: string,
				_vibration: number[],
				_bypassDnd: boolean,
				switchedOff: boolean,
			) => {
				const blocked = mockChannels.get(id)?.blocked ?? switchedOff
				mockChannels.set(id, { id, name, importance: 4, sound, vibration: true, blocked })
				return true
			},
		}
	})
	afterAll(() => {
		Platform.OS = previous
	})

	it('names each channel after its family', async () => {
		await ensureAll()
		expect(mockChannels.get(familyChannelId('message'))?.name).toBe(
			'field.notifications.channels.message',
		)
		expect(mockChannels.get(CRITICAL_FAMILY_CHANNELS.sos.plain)?.name).toBe(
			'field.notifications.channels.sos',
		)
	})

	it('gives Message and Destination their own sound and vibration', async () => {
		await ensureAll()
		expect(mockChannels.get(familyChannelId('message'))).toMatchObject({
			importance: 4,
			sound: 'faufil_message',
			vibrationPattern: [1, 300],
		})
		expect(mockChannels.get(familyChannelId('destination'))).toMatchObject({
			importance: 4,
			sound: 'faufil_destination',
			vibrationPattern: [1, 200, 150, 200],
		})
	})

	it('creates SOS and Urgent on the alarm stream, each with its sound', async () => {
		await ensureAll()
		expect(mockChannels.get(CRITICAL_FAMILY_CHANNELS.sos.plain)?.sound).toBe('faufil_sos')
		expect(mockChannels.get(CRITICAL_FAMILY_CHANNELS.urgent.plain)?.sound).toBe('faufil_urgent')
	})

	it('keeps Information and the mission channel silent', async () => {
		await ensureAll()
		for (const id of [familyChannelId('information'), MISSION_NOTIFICATION_CHANNEL_ID]) {
			expect(mockChannels.get(id)).toMatchObject({ importance: 2 })
			expect(mockChannels.get(id)?.sound).toBeUndefined()
		}
	})

	it('moves an existing install to the new channels once, deleting the old ones', async () => {
		seedOld()
		mockChannels.set('alerts-critical-v3', { id: 'alerts-critical-v3', name: 'x', importance: 4 })
		await ensureAll()
		expect([...mockChannels.keys()].sort()).toEqual(
			[...NEW_IDS, NEXT_POINT_ID, ...CRITICAL_IDS, MISSION_NOTIFICATION_CHANNEL_ID].sort(),
		)
		expect(mockDeleted.sort()).toEqual([...OLD_IDS, 'alerts-critical-v3'].sort())
		await ensureAll()
		expect(mockDeleted).toHaveLength(OLD_IDS.length + 1)
	})

	it('moves a switched-off channel under its new name, still switched off', async () => {
		seedOld({ blocked: true })
		await ensureAll()
		for (const id of NEW_IDS) expect(mockChannels.get(id)?.blocked).toBe(true)
		for (const id of OLD_IDS) expect(mockChannels.has(id)).toBe(false)
	})

	it('gives a switched-off channel its sound back for when the person switches it on', async () => {
		seedOld({ blocked: true })
		await ensureAll()
		expect(mockChannels.get(familyChannelId('message'))).toMatchObject({
			importance: 0,
			sound: 'faufil_message',
		})
	})

	it('keeps an old channel while a pending reminder names it', async () => {
		seedOld()
		mockPendingOn = ['solo-reminder']
		await ensureAll()
		expect(mockChannels.has('solo-reminder')).toBe(true)
		mockPendingOn = []
		await ensureAll()
		expect(mockChannels.has('solo-reminder')).toBe(false)
	})

	it('touches no channel store on iOS beyond the creation call', async () => {
		Platform.OS = 'ios'
		seedOld()
		await ensureAll()
		expect(mockDeleted).toEqual([])
	})
})
