import { useCallback, useState } from 'react'

import { loadTerrainEnabled, persistTerrainEnabled } from '@/lib/map-terrain'

// The « 3D » box: what this workstation ticked, unless the instance turned 3D off
// (`tilesUrl` null, NAVIS_TERRAIN_URL=off). `off` wins over a box ticked before.
export function useTerrainEnabled(tilesUrl: string | null) {
	const [stored, setStored] = useState(() => loadTerrainEnabled(window.localStorage))
	const setEnabled = useCallback((value: boolean) => {
		setStored(value)
		persistTerrainEnabled(window.localStorage, value)
	}, [])
	const switchTo2d = useCallback(() => setEnabled(false), [setEnabled])
	const available = tilesUrl !== null
	return { available, enabled: available && stored, setEnabled, switchTo2d }
}
