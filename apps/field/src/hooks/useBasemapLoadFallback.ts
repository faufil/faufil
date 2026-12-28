import { isThirdPartyBasemap, shownBasemapId } from '@faufil/domain'
import { type Dispatch, type SetStateAction, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { MapStyleId } from '../lib/map-styles'
import { type ToastQueueState, enqueueToast } from '../lib/toast-queue'

export interface BasemapLoadFallbackArgs {
	// The Liaison is lost: the public tile hosts are out of reach too.
	offline: boolean
	setToasts: Dispatch<SetStateAction<ToastQueueState>>
}

// Online, a basemap that fails to load gives way to « Rues » for this
// session when the server profile serves it, with a message. The stored choice is left
// alone. Offline, the offline map's rule (basemap-availability.ts) wins: the
// selection passes through untouched and a failure is not reported.
export function useBasemapLoadFallback(
	selectedStyleId: MapStyleId,
	hasInstanceStyle: boolean,
	{ offline, setToasts }: BasemapLoadFallbackArgs,
) {
	const { t } = useTranslation()
	const [failedStyleId, setFailedStyleId] = useState<MapStyleId | null>(null)
	const shownWhenOnline = shownBasemapId(selectedStyleId, failedStyleId, hasInstanceStyle)

	function onMapLoadFailed() {
		if (offline || !isThirdPartyBasemap(shownWhenOnline, hasInstanceStyle)) return
		setFailedStyleId(shownWhenOnline)
		const message = t('field.map.basemapUnavailable')
		setToasts((queue) =>
			enqueueToast(queue, { id: `basemap-${shownWhenOnline}`, message, tone: 'warning' }),
		)
	}

	return { styleId: offline ? selectedStyleId : shownWhenOnline, onMapLoadFailed }
}
