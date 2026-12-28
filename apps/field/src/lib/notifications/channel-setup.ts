import notifyKit, { AndroidImportance } from 'react-native-notify-kit'

import { Platform } from 'react-native'

import type { NotificationChannel } from './types'
import { deleteUnusedChannels } from './unused-channels'

// notify-kit creates a channel with no sound at all unless `sound` is given
// (ChannelManager.java: `setSound(null, null)`), so every alerting channel names one.
// 'low' is silent (no sound/vibration/heads-up) but still shows in the shade, the
// right level for a frequently-updated ongoing notification.
export const CHANNEL_SOUND = { sound: 'default', vibration: true } as const

// A family's own sound and vibration (res/raw, generate-notification-assets.mjs).
function soundOf({
	importance = 'high',
	alarm = false,
	sound,
	vibrationPattern,
}: NotificationChannel) {
	if (alarm) return { ...CHANNEL_SOUND, vibrationPattern: [300, 500, 300, 500] }
	if (importance !== 'high') return {}
	return {
		...CHANNEL_SOUND,
		...(sound ? { sound } : {}),
		...(vibrationPattern ? { vibrationPattern } : {}),
	}
}

// The earlier channels still there, and whether the person switched one off while `id`
// doesn't exist yet. Android only: iOS has no channels.
async function readReplaced({ id, replaces = [] }: NotificationChannel) {
	if (Platform.OS !== 'android' || replaces.length === 0) return { ids: [], blocked: false }
	const [current, ...previous] = await Promise.all(
		[id, ...replaces].map((channelId) => notifyKit.getChannel(channelId)),
	)
	const found = previous.flatMap((channel) => (channel ? [channel] : []))
	return {
		ids: found.map((channel) => channel.id),
		blocked: !current && found.some((channel) => channel.blocked),
	}
}

// Created at importance NONE, a channel starts switched off; the person can switch it back on.
function importanceOf(
	{ importance }: NotificationChannel,
	switchedOff: boolean,
): AndroidImportance {
	if (switchedOff) return AndroidImportance.NONE
	return importance === 'low' ? AndroidImportance.LOW : AndroidImportance.HIGH
}

export async function createChannel(channel: NotificationChannel): Promise<void> {
	const replaced = await readReplaced(channel)
	// A channel the person switched off moves to its new name switched off: the settings keep
	// one entry, under the new name, which the person can switch back on with its sound.
	await notifyKit.createChannel({
		id: channel.id,
		name: channel.name,
		importance: importanceOf(channel, replaced.blocked),
		...soundOf(channel),
	})
	if (replaced.ids.length > 0) await deleteUnusedChannels(replaced.ids)
}
