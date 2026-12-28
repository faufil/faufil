import { useState } from 'react'

import { useMapDisplayPreferences } from '../use-map-display-preferences'

// On a phone the POI names are hidden by default, for lack of room. The
// phone's « Noms des POI » is its own choice, kept apart from the desktop one: turning it on
// in a narrow window changes nothing once the window is wide again.
const PHONE_SHOW_POI_LABELS_KEY = 'faufil-map-show-poi-labels-phone'

export function loadPhoneShowPoiLabels(storage: Pick<Storage, 'getItem'>): boolean {
	return storage.getItem(PHONE_SHOW_POI_LABELS_KEY) === 'true'
}

export function persistPhoneShowPoiLabels(storage: Pick<Storage, 'setItem'>, value: boolean): void {
	storage.setItem(PHONE_SHOW_POI_LABELS_KEY, String(value))
}

/** The map's display preferences, with the POI names of the layout on screen. */
export function useLayoutMapDisplayPreferences(phone: boolean) {
	const preferences = useMapDisplayPreferences()
	const [phonePoiLabels, setPhonePoiLabels] = useState(() =>
		loadPhoneShowPoiLabels(window.localStorage),
	)
	if (!phone) return preferences
	return { ...preferences, showPoiLabels: phonePoiLabels, setShowPoiLabels: setPhonePoiLabels }
}
