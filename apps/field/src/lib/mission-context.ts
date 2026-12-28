// The last-known mission context (Asset Status + POI destination),
// persisted per device so the headless task (no React tree, see headless-task.ts)
// can rebuild the notification from a fresh GPS fix without waiting on a network
// round-trip. Written by the foreground hook whenever `field.missionContext`
// resolves, and refreshed by the headless task itself between foreground
// sessions — same "persisted context outside React" pattern as active-operation.ts.
import AsyncStorage from '@react-native-async-storage/async-storage'

import type { MissionContext } from './notifications/mission-notification'

const STORAGE_KEY = 'faufil-field-mission-context'

export async function persistMissionContext(context: MissionContext | null): Promise<void> {
	if (context) {
		await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(context))
	} else {
		await AsyncStorage.removeItem(STORAGE_KEY)
	}
}

export async function loadMissionContext(): Promise<MissionContext | null> {
	try {
		const raw = await AsyncStorage.getItem(STORAGE_KEY)
		return raw ? (JSON.parse(raw) as MissionContext) : null
	} catch {
		return null
	}
}
