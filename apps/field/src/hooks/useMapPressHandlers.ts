import type {
	CameraRef,
	GeoJSONSourceRef,
	PressEventWithFeatures,
} from '@maplibre/maplibre-react-native'
import type { Dispatch, RefObject, SetStateAction } from 'react'
import { useTranslation } from 'react-i18next'
import type { NativeSyntheticEvent } from 'react-native'

import type { PoiCreateEntry } from '../lib/poi-outbox'
import { type ToastQueueState, enqueueToast } from '../lib/toast-queue'
import type { FieldOutboxApi } from './useFieldOutbox'

interface Props {
	markerSourceRef: RefObject<GeoJSONSourceRef | null>
	cameraRef: RefObject<CameraRef | null>
	outbox: FieldOutboxApi
	// Opens the POI's sheet, or makes it a point of « Nouvelle tournée ».
	onPoiPress: (poiId: string) => void
	setToasts: Dispatch<SetStateAction<ToastQueueState>>
	setSelectedAssetId: Dispatch<SetStateAction<string | null>>
	setAssetSheetVisible: Dispatch<SetStateAction<boolean>>
	setSelectedZoneId: Dispatch<SetStateAction<string | null>>
	setZoneSheetVisible: Dispatch<SetStateAction<boolean>>
}

// The combined Moyen+POI marker source's own declarative onPress, and
// the Zone source's own — extracted out of MapScreen's own body as a single
// "what does tapping the map do" concern. Every pressable Source is
// hit-tested before the Map's own onPress (maplibre's own dispatch order),
// and `event.nativeEvent.features[0]` carries whichever feature matched.
export function useMapPressHandlers({
	markerSourceRef,
	cameraRef,
	outbox,
	onPoiPress,
	setToasts,
	setSelectedAssetId,
	setAssetSheetVisible,
	setSelectedZoneId,
	setZoneSheetVisible,
}: Props) {
	const { t } = useTranslation()

	// Zooms the camera to exactly the level at which the tapped cluster splits
	// (getClusterExpansionZoom, resolved natively from the source's own
	// supercluster index), centered on the cluster's centroid. The optional
	// chaining is load-bearing under test — the maplibre mock's source may not
	// expose the ref method.
	async function expandCluster(feature: GeoJSON.Feature) {
		const clusterId = feature.properties?.cluster_id
		if (typeof clusterId !== 'number' || feature.geometry.type !== 'Point') return
		const zoom = await markerSourceRef.current?.getClusterExpansionZoom(clusterId)
		if (zoom == null) return
		const [lon, lat] = feature.geometry.coordinates
		cameraRef.current?.flyTo({ center: [lon, lat], zoom })
	}

	// Moyens have no tap behavior (kept as-is per this ticket's own
	// scope) — only a `kind: 'poi'` feature opens the sheet, reusing the same
	// setters the old per-marker ViewAnnotation `onPress` already called.
	function handleMarkerPress(event: NativeSyntheticEvent<PressEventWithFeatures>) {
		const feature = event.nativeEvent.features[0]
		if (!feature?.properties) return
		// A tap that landed on a cluster bubble (supercluster tags it with
		// `point_count`/`cluster_id`) zooms in to break it apart, rather than
		// opening any sheet — the individual markers only exist past the
		// expansion zoom.
		if (feature.properties.point_count) {
			void expandCluster(feature)
			return
		}
		if (feature.properties.kind === 'poi') {
			onPoiPress(feature.properties.poiId)
		} else if (feature.properties.kind === 'unsynced-poi' && feature.properties.outboxClientId) {
			// A queued creation is still its author's to withdraw. Offered through the
			// toast rather than a sheet: it is one decision, and a sheet over the map for it
			// would be heavier than the act itself.
			const clientId = feature.properties.outboxClientId
			// This marker `kind` only ever comes from a `poi-create` entry (outboxMarkers below
			// filters to exactly that kind) — narrowed here so `entry.payload` type-checks
			// against the union of outbox kinds.
			const entry = outbox.entries.find(
				(candidate): candidate is PoiCreateEntry =>
					candidate.kind === 'poi-create' && candidate.id === clientId,
			)
			if (!entry) return
			setToasts((queue) =>
				enqueueToast(queue, {
					id: `outbox-${clientId}`,
					message:
						entry.status === 'failed'
							? t(entry.failureReason ?? 'field.poiOutbox.failureRefused', {
									name: entry.payload.name,
								})
							: t('field.poiOutbox.queued', { name: entry.payload.name }),
					tone: entry.status === 'failed' ? 'warning' : 'success',
					action: {
						labelKey: entry.status === 'failed' ? 'field.map.close' : 'field.poiOutbox.cancel',
						actionId: `outbox:${clientId}`,
					},
				}),
			)
		} else if (feature.properties.kind === 'moyen' && feature.properties.moyenAssetId) {
			// A Moyen marker now opens its read-only detail sheet (was a no-op).
			setSelectedAssetId(feature.properties.moyenAssetId)
			setAssetSheetVisible(true)
		}
	}

	// Same declarative onPress mechanism as the marker source
	// above, for Zone tap-to-view-details.
	function handleZonePress(event: NativeSyntheticEvent<PressEventWithFeatures>) {
		const feature = event.nativeEvent.features[0]
		if (feature?.properties?.zoneId) {
			setSelectedZoneId(feature.properties.zoneId)
			setZoneSheetVisible(true)
		}
	}

	return { handleMarkerPress, handleZonePress }
}
