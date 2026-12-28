import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo } from 'react'
import { Layer, Source } from 'react-map-gl/maplibre'

import { fetchLayerImage } from '@/lib/layer-image-api'
import {
	type MapReferenceImageRow,
	visibleReferenceImages,
} from '@/lib/layer-tree/reference-images'
import { useTRPC } from '@/lib/trpc'

import { MapImagePlacement, PLACEMENT_LAYER_IDS } from './map-image-placement'
import { useReferenceLayersOrder } from './use-reference-layers-order'
import { useOptionalOperationWorkspace } from './workspace-context'

const NO_CHOICES = {}
const imageLayerId = (sourceId: string) => `map-image-${sourceId}-layer`

// The image of an Image calée, fetched by hand: MapLibre's own loader would not
// send the session cookie to the API's origin. A file never changes once
// uploaded, so it is never stale; the map and « Re-caler » share it.
export function layerImageQuery(sourceId: string) {
	return {
		queryKey: ['layer-image', sourceId],
		queryFn: ({ signal }: { signal: AbortSignal }) => fetchLayerImage(sourceId, signal),
		staleTime: Number.POSITIVE_INFINITY,
	}
}

// Each image on the map owns its object URL, released when it leaves the map.
function useObjectUrl(blob: Blob | undefined) {
	const url = useMemo(() => (blob ? URL.createObjectURL(blob) : null), [blob])
	useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url])
	return url
}

function ReferenceImage({ image }: { image: MapReferenceImageRow }) {
	const { data: blob } = useQuery(layerImageQuery(image.id))
	const url = useObjectUrl(blob)
	if (!url) return null
	return (
		<Source id={`map-image-${image.id}-source`} type="image" url={url} coordinates={image.corners}>
			<Layer
				id={imageLayerId(image.id)}
				type="raster"
				paint={{ 'raster-opacity': image.opacity / 100, 'raster-fade-duration': 0 }}
			/>
		</Source>
	)
}

// The Images calées on the map, from the same `layer.tree`
// and local choices as the Calques tab, under the operational layers like the
// tiles. The image being placed is drawn by `MapImagePlacement`, with its handles.
// One ordering for every raster, tiles first and the placement on top: two
// would keep moving each other's layers under the anchor.
export function MapReferenceImages({
	operationId,
	tileLayerIds,
}: { operationId: string; tileLayerIds: string[] }) {
	const trpc = useTRPC()
	const { data: tree } = useQuery(trpc.layer.tree.queryOptions({ operationId }))
	const layerWorkspace = useOptionalOperationWorkspace()?.layerWorkspace
	const overrides = layerWorkspace?.visibilityOverrides ?? NO_CHOICES
	const opacity = layerWorkspace?.sourceOpacity ?? NO_CHOICES
	const placingId = layerWorkspace?.imagePlacement.draft?.sourceId ?? null
	const images = useMemo(
		() => (tree ? visibleReferenceImages(tree, overrides, opacity, placingId) : []),
		[tree, overrides, opacity, placingId],
	)
	useReferenceLayersOrder([
		...tileLayerIds,
		...images.map((image) => imageLayerId(image.id)),
		...PLACEMENT_LAYER_IDS,
	])
	return (
		<>
			{images.map((image) => (
				<ReferenceImage key={image.id} image={image} />
			))}
			{layerWorkspace && <MapImagePlacement session={layerWorkspace.imagePlacement} />}
		</>
	)
}
