import AsyncStorage from '@react-native-async-storage/async-storage'

import { type MapStyleId, isMapStyleId } from './map-styles'

// Map display preferences (basemap, name labels) persist per device, in
// plain AsyncStorage like language.ts (no secret involved, so no need for Keychain).

const MAP_STYLE_KEY = 'faufil-field-map-style'
const SHOW_MOYEN_LABELS_KEY = 'faufil-field-map-show-moyen-labels'
const SHOW_POI_LABELS_KEY = 'faufil-field-map-show-poi-labels'

// Null when nothing was chosen by hand: the default follows the server profile.
export async function loadStoredMapStyleId(): Promise<MapStyleId | null> {
	try {
		const raw = await AsyncStorage.getItem(MAP_STYLE_KEY)
		return isMapStyleId(raw) ? raw : null
	} catch {
		return null
	}
}

export async function persistMapStyleId(styleId: MapStyleId): Promise<void> {
	await AsyncStorage.setItem(MAP_STYLE_KEY, styleId)
}

// Both label toggles default to shown — an absent key (first launch, or a device
// that's never touched this setting) must read as "on", not "off".
async function loadBooleanFlag(key: string): Promise<boolean> {
	try {
		const raw = await AsyncStorage.getItem(key)
		return raw === null ? true : raw === 'true'
	} catch {
		return true
	}
}

export function loadStoredShowMoyenLabels(): Promise<boolean> {
	return loadBooleanFlag(SHOW_MOYEN_LABELS_KEY)
}

export async function persistShowMoyenLabels(value: boolean): Promise<void> {
	await AsyncStorage.setItem(SHOW_MOYEN_LABELS_KEY, String(value))
}

export function loadStoredShowPoiLabels(): Promise<boolean> {
	return loadBooleanFlag(SHOW_POI_LABELS_KEY)
}

export async function persistShowPoiLabels(value: boolean): Promise<void> {
	await AsyncStorage.setItem(SHOW_POI_LABELS_KEY, String(value))
}
