import { useCallback, useState } from 'react'

import { loadTerrainEnabled, persistTerrainEnabled } from '@/lib/map-terrain-preferences'

// The 3D view this workstation chose, unless FAUFIL_TERRAIN_URL=off (`tilesUrl` null) wins.
export function useTerrainEnabled(tilesUrl: string | null) {
	const [stored, setStored] = useState(() => loadTerrainEnabled(window.localStorage))
	const setEnabled = useCallback((value: boolean) => {
		setStored(value)
		persistTerrainEnabled(window.localStorage, value)
	}, [])
	const switchTo2d = useCallback(() => setEnabled(false), [setEnabled])
	const fallBackTo2d = useCallback(() => setStored(false), [])
	const available = tilesUrl !== null
	return { available, enabled: available && stored, setEnabled, switchTo2d, fallBackTo2d }
}
