import AsyncStorage from '@react-native-async-storage/async-storage'

import type { WireOuting } from './solo-outing-schedule'

// The phone's own copy of the running Sortie, so a restart with no network still
// shows the banner and can answer. Only the Sortie is kept, not the whole
// `field.missionContext` (its active Alertes must never be restored as if they were current).
export const SOLO_OUTING_STORAGE_KEY = 'faufil-field-solo-outing'

export async function saveSoloOuting(
	operationId: string,
	outing: WireOuting | null,
): Promise<void> {
	if (outing === null) {
		// Another Operation's Sortie stays: only its own answer may forget it.
		if ((await loadSoloOuting(operationId)) !== null) {
			await AsyncStorage.removeItem(SOLO_OUTING_STORAGE_KEY)
		}
		return
	}
	await AsyncStorage.setItem(SOLO_OUTING_STORAGE_KEY, JSON.stringify({ operationId, outing }))
}

export async function loadSoloOuting(operationId: string): Promise<WireOuting | null> {
	try {
		const raw = await AsyncStorage.getItem(SOLO_OUTING_STORAGE_KEY)
		if (!raw) return null
		const stored = JSON.parse(raw) as { operationId: string; outing: WireOuting }
		return stored.operationId === operationId ? stored.outing : null
	} catch {
		return null
	}
}
