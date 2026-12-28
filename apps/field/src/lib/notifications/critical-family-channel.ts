import type { CriticalFamily } from '@faufil/domain'
import notifyKit, { AndroidImportance } from 'react-native-notify-kit'

import { NativeModules } from 'react-native'

import { CHANNEL_SOUND } from './channel-setup'
import { deleteUnusedChannels } from './unused-channels'

// The SOS and Urgent channels: on the alarm stream, each with
// its sound (NavisNotificationModule.kt). Android freezes `bypassDnd` at creation and gives a
// deleted channel its old settings back under the same id: hence two ids per family,
// the first created without "Do Not Disturb" access, the second once it is granted.
export type { CriticalFamily }

export const CRITICAL_FAMILY_CHANNELS: Record<CriticalFamily, { plain: string; bypass: string }> = {
	sos: { plain: 'family-sos', bypass: 'family-sos-dnd' },
	urgent: { plain: 'family-urgent', bypass: 'family-urgent-dnd' },
}

// The one urgent pair these replace, the one in use first.
export const REPLACED_CRITICAL_CHANNEL_IDS = [
	'alerts-critical-v4',
	'alerts-critical-v3',
	'alerts-critical-v2',
	'alerts-critical',
]

// Vibration in Android's form: wait, vibrate, wait, vibrate (ms).
const ALARM: Record<CriticalFamily, { sound: string; vibration: number[] }> = {
	sos: { sound: 'faufil_sos', vibration: [0, 1500, 500, 1500, 500, 1500, 500, 1500] },
	urgent: { sound: 'faufil_urgent', vibration: [0, 250, 150, 250, 150, 250] },
}

// "SOS" and "Urgent" in both languages: the name when no caller gave one (a push, app closed).
const DEFAULT_NAME: Record<CriticalFamily, string> = { sos: 'SOS', urgent: 'Urgent' }

export interface CriticalChannel {
	id: string
	bypassDnd: boolean
	// null: the native module can't answer.
	accessGranted: boolean | null
}

type Channel = Awaited<ReturnType<typeof notifyKit.getChannel>>

const readDndAccess = (): Promise<boolean | null> =>
	Promise.resolve()
		.then(() => NativeModules.NavisDnd.isAccessGranted())
		.catch(() => null)

// A channel the person switched off rings for nothing, whatever its `bypassDnd` says.
function pierces(channel: Channel): boolean {
	return channel?.bypassDnd === true && channel.blocked !== true
}

// The replaced channel in use, when the person had switched it off.
async function switchedOffReplaced(): Promise<Channel> {
	for (const id of REPLACED_CRITICAL_CHANNEL_IDS) {
		const channel = await notifyKit.getChannel(id)
		if (channel) return channel.blocked ? channel : null
	}
	return null
}

// Without the native module (a build not rebuilt): a sounding channel on the notification
// stream. Quieter, but a SOS still shows.
async function createFallback(id: string, name: string, switchedOff: boolean): Promise<void> {
	const importance = switchedOff ? AndroidImportance.NONE : AndroidImportance.HIGH
	await notifyKit.createChannel({ id, name, importance, ...CHANNEL_SOUND })
}

// `switchedOff`: created at importance NONE, for a replaced channel the person had switched off.
async function create(
	family: CriticalFamily,
	id: string,
	name: string,
	bypassDnd: boolean,
	switchedOff = false,
) {
	const { sound, vibration } = ALARM[family]
	try {
		await NativeModules.NavisNotification.ensureAlarmChannel(
			id,
			name,
			sound,
			vibration,
			bypassDnd,
			switchedOff,
		)
	} catch {
		await createFallback(id, name, switchedOff)
	}
}

async function settle(
	family: CriticalFamily,
	accessGranted: boolean | null,
	name?: string,
): Promise<CriticalChannel> {
	const { plain, bypass } = CRITICAL_FAMILY_CHANNELS[family]
	const [plainChannel, bypassChannel] = await Promise.all([
		notifyKit.getChannel(plain),
		notifyKit.getChannel(bypass),
	])
	// A channel switched off stays off: it moves to the plain id switched off, never to the bypass
	// one. The replaced channel then goes with the others (ensureCriticalFamilyChannels).
	if (!plainChannel && !bypassChannel && (await switchedOffReplaced())) {
		await create(family, plain, name ?? DEFAULT_NAME[family], false, true)
		return { id: plain, bypassDnd: false, accessGranted }
	}
	const useBypass =
		bypassChannel !== null || (accessGranted === true && plainChannel?.blocked !== true)
	const id = useBypass ? bypass : plain
	const existing = useBypass ? bypassChannel : plainChannel
	if (existing && !name) return { id, bypassDnd: pierces(existing), accessGranted }
	await create(family, id, name ?? existing?.name ?? DEFAULT_NAME[family], useBypass)
	return { id, bypassDnd: pierces(await notifyKit.getChannel(id)), accessGranted }
}

let queue: Promise<unknown> = Promise.resolve()

// One call at a time: two concurrent repairs would read a channel the other one is replacing.
function serialized<T>(task: () => Promise<T>): Promise<T> {
	const next = queue.then(task)
	queue = next.catch(() => undefined)
	return next
}

// The channel to post on, created or repaired first (access granted since its creation).
export function syncCriticalFamilyChannel(
	family: CriticalFamily,
	name?: string,
): Promise<CriticalChannel> {
	return serialized(async () => settle(family, await readDndAccess(), name))
}

// The setup call, with the names in the person's language. Then the replaced channels go,
// and the plain one of a family that moved to its bypass id, once nothing shown names them.
export async function ensureCriticalFamilyChannels(
	names: Record<CriticalFamily, string>,
): Promise<void> {
	const sos = await syncCriticalFamilyChannel('sos', names.sos)
	const urgent = await syncCriticalFamilyChannel('urgent', names.urgent)
	const inUse = new Set([sos.id, urgent.id])
	const plainTwins = Object.values(CRITICAL_FAMILY_CHANNELS).flatMap(({ plain, bypass }) =>
		inUse.has(bypass) ? [plain] : [],
	)
	await serialized(() =>
		deleteUnusedChannels(
			[...REPLACED_CRITICAL_CHANNEL_IDS, ...plainTwins].filter((id) => !inUse.has(id)),
		),
	)
}
