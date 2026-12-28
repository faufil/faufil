import { useEffect, useState } from 'react'

import { loadStoredMapStyleId, persistMapStyleId } from '../lib/map-preferences'
import type { MapStyleId } from '../lib/map-styles'

// The basemap chosen by hand on this device, null until one is: the default then
// follows the server profile. `ready` stays false until the stored value is read,
// so the map mounts with it and never loads the default first (a switch during the first
// load lost every layer on Android).
export function useStoredMapStyleId() {
	const [storedStyleId, setStoredStyleId] = useState<MapStyleId | null>(null)
	const [ready, setReady] = useState(false)
	useEffect(() => {
		loadStoredMapStyleId().then((styleId) => {
			setStoredStyleId(styleId)
			setReady(true)
		})
	}, [])
	function select(styleId: MapStyleId) {
		setStoredStyleId(styleId)
		void persistMapStyleId(styleId)
	}
	return { storedStyleId, ready, select }
}
