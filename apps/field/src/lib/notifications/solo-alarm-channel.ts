import { NativeModules, Platform } from 'react-native'

import { logDiagnosticEvent } from '../diagnostic-log'
import type { notifyKitProvider } from './notify-kit-provider'
import { deleteUnusedChannels } from './unused-channels'

// Android: the Sortie en solo's alarm channel, on the alarm stream. Created natively
// (NavisAlarmChannelModule.kt), which also picks the id.

// The channel notify-kit created, silent in silent mode. Still the fallback when the
// native module can't answer: a quiet alarm beats none.
export const LEGACY_ALARM_CHANNEL_ID = 'solo-alarm'
const REPLACEABLE_CHANNEL_IDS = [LEGACY_ALARM_CHANNEL_ID, 'solo-alarm-v2']

async function askNative(
	ask: (native: typeof NativeModules.NavisAlarmChannel) => Promise<string | null>,
): Promise<string | null> {
	if (Platform.OS !== 'android') return null
	try {
		return await ask(NativeModules.NavisAlarmChannel)
	} catch (error) {
		logDiagnosticEvent('warn', `[solo-outing] alarm channel unavailable: ${String(error)}`)
		return null
	}
}

export function ensureNativeAlarmChannel(name: string): Promise<string | null> {
	return askNative((native) => native.ensure(name))
}

// The native channel when the module answers, else the legacy one through `provider`.
export async function ensureAlarmChannel(
	provider: Pick<typeof notifyKitProvider, 'ensureChannel'>,
	name: string,
): Promise<string> {
	const nativeId = await ensureNativeAlarmChannel(name)
	if (nativeId !== null) return nativeId
	await provider.ensureChannel({
		id: LEGACY_ALARM_CHANNEL_ID,
		name,
		importance: 'high',
		alarm: true,
	})
	return LEGACY_ALARM_CHANNEL_ID
}

export function nativeAlarmChannelId(): Promise<string | null> {
	return askNative((native) => native.channelId())
}

// Call once the alarms are scheduled on `currentId`. A channel stays while a pending trigger
// names it (another Operation's Sortie) or a shown notification does (a ringing alarm).
export async function pruneOldAlarmChannels(currentId: string): Promise<void> {
	if (Platform.OS !== 'android' || currentId === LEGACY_ALARM_CHANNEL_ID) return
	try {
		await deleteUnusedChannels(REPLACEABLE_CHANNEL_IDS.filter((id) => id !== currentId))
	} catch (error) {
		logDiagnosticEvent('warn', `[solo-outing] old alarm channel kept: ${String(error)}`)
	}
}
