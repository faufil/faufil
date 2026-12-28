import { isThirdPartyBasemap, shownBasemapId } from '@faufil/domain'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { basemapProbeUrl, isBasemapReachable } from '@/lib/basemap-probe'
import { HAS_INSTANCE_STYLE } from '@/lib/default-map-style'
import { loadMapStyleId } from '@/lib/map-preferences'
import { MAP_STYLES, type MapStyleId } from '@/lib/map-styles'

interface Options {
	hasInstanceStyle?: boolean
	fetchImpl?: typeof fetch
}

// On an instance that serves its own style, a chosen basemap that cannot
// be reached gives way to « Rues » for this session, with a message. The stored choice
// is untouched: it comes back on the next visit. Without an instance style
// there is nothing to fall back on, and nothing is fetched to find out.
export function useBasemapFallback(
	selectedId: MapStyleId,
	{ hasInstanceStyle = HAS_INSTANCE_STYLE, fetchImpl }: Options = {},
): MapStyleId {
	const { t } = useTranslation()
	const [failedId, setFailedId] = useState<MapStyleId | null>(null)

	useEffect(() => {
		if (!isThirdPartyBasemap(selectedId, hasInstanceStyle)) return
		const url = basemapProbeUrl(selectedId, MAP_STYLES[selectedId])
		if (url === null) return
		let current = true
		void isBasemapReachable(url, fetchImpl).then((reachable) => {
			if (!current || reachable) return
			setFailedId(selectedId)
			toast.warning(t('workspace.map.basemapUnavailable'))
		})
		return () => {
			current = false
		}
	}, [selectedId, hasInstanceStyle, fetchImpl, t])

	return shownBasemapId(selectedId, failedId, hasInstanceStyle)
}

// The device's stored basemap, read once at mount, with the fallback above: for the
// maps that offer no basemap picker of their own (drill-downs, previews).
export function useStoredBasemap(): MapStyleId {
	const [storedId] = useState(() => loadMapStyleId(window.localStorage))
	return useBasemapFallback(storedId)
}
