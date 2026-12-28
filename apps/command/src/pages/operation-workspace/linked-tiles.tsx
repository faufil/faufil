import type { LabelRule } from '@faufil/domain'
import type { ExpressionSpecification } from 'maplibre-gl'
import { useEffect, useState } from 'react'
import { Layer, Source as MapSource, useMap } from 'react-map-gl/maplibre'

import {
	LABEL_PAINT,
	areaLabelLayout,
	labelFilter,
	lineLabelLayout,
	linkedLabelField,
} from '@/lib/layer-tree/label-layers'
import { type LinkedSource, linkedSource } from '@/lib/layer-tree/linked-source'
import {
	CredentialedSource,
	ensurePmtilesProtocol,
	pmtilesProtocol as protocol,
} from '@/lib/layer-tree/pmtiles-archive'
import { PMTiles } from 'pmtiles'

import type { LinkedPointStyle } from '@/lib/layer-tree/icon-expressions'
import { sizeSortKey } from '@/lib/layer-tree/point-size'

import { objectLayerIds } from './layer-object-style-layers'
import { LinkedIconLayer } from './point-icon-layers'

// The vector source of a Calque lié is `linked-<layerId>`.
export const LINKED_SOURCE_PREFIX = 'linked-'

export function styleLayerIds(layerId: string, sourceLayer: string): string[] {
	return ['fill', 'line', 'circle'].map(
		(kind) => `${LINKED_SOURCE_PREFIX}${layerId}-${sourceLayer}-${kind}`,
	)
}

// One Calque lié's PMTiles, styled as its Calque.
export function LinkedTiles({
	layerId,
	url,
	color,
	strokeWidth,
	fillOpacity,
	point,
	label,
	onSourceLayers,
	focused,
}: {
	layerId: string
	url: string
	// A value, or a MapLibre expression picking the object's class.
	color: ExpressionSpecification | string
	strokeWidth: number
	// 0 to 1.
	fillOpacity: ExpressionSpecification | number
	// The points' radius in px and their icon.
	point: LinkedPointStyle
	label: LabelRule
	onSourceLayers: (layerId: string, sourceLayers: string[]) => void
	// The Calque being set: drawn above the veil that dims the rest.
	focused: boolean
}) {
	const [source, setSource] = useState<LinkedSource | null>(null)
	const { current: map } = useMap()
	// Under the Objets, as in the mount order; above the veil while focused. Only
	// an anchor already on the map: MapLibre refuses a layer before a missing one.
	const anchor = objectLayerIds(focused ? '-focus' : '').fill
	const beforeId = map?.getMap().getLayer(anchor) ? anchor : undefined

	useEffect(() => {
		const archive = new PMTiles(new CredentialedSource(url))
		protocol.add(archive)
		let cancelled = false
		ensurePmtilesProtocol()
			.then(() => Promise.all([archive.getMetadata(), archive.getHeader()]))
			.then(([metadata, header]) => {
				if (cancelled) return
				const next = linkedSource(metadata, header)
				setSource(next)
				onSourceLayers(layerId, next.sourceLayers)
			})
			.catch(() => {
				if (!cancelled) setSource(null)
			})
		return () => {
			cancelled = true
			protocol.tiles.delete(url)
		}
	}, [layerId, url, onSourceLayers])

	if (!source || source.sourceLayers.length === 0) return null
	const labelField = linkedLabelField(label)
	const { radius } = point
	return (
		<MapSource
			key={url}
			id={`${LINKED_SOURCE_PREFIX}${layerId}`}
			type="vector"
			tiles={[`pmtiles://${url}/{z}/{x}/{y}`]}
			minzoom={source.minzoom}
			maxzoom={source.maxzoom}
		>
			{source.sourceLayers.flatMap((sourceLayer) => {
				const [fill, line, circle] = styleLayerIds(layerId, sourceLayer)
				return [
					<Layer
						key={fill}
						id={fill}
						type="fill"
						beforeId={beforeId}
						source-layer={sourceLayer}
						filter={['==', ['geometry-type'], 'Polygon']}
						paint={{ 'fill-color': color, 'fill-opacity': fillOpacity }}
					/>,
					<Layer
						key={line}
						id={line}
						type="line"
						beforeId={beforeId}
						source-layer={sourceLayer}
						filter={['!=', ['geometry-type'], 'Point']}
						layout={{ 'line-cap': 'round', 'line-join': 'round' }}
						paint={{ 'line-color': color, 'line-width': strokeWidth }}
					/>,
					<Layer
						key={circle}
						id={circle}
						type="circle"
						beforeId={beforeId}
						source-layer={sourceLayer}
						filter={['==', ['geometry-type'], 'Point']}
						// The large points under the small ones, so none disappears.
						layout={{ 'circle-sort-key': sizeSortKey(radius) }}
						paint={{
							'circle-color': color,
							'circle-radius': radius,
							'circle-stroke-color': '#ffffff',
							'circle-stroke-width': 2,
						}}
					/>,
					<LinkedIconLayer
						key={`${circle}-icon`}
						id={`${circle}-icon`}
						beforeId={beforeId}
						sourceLayer={sourceLayer}
						point={point}
					/>,
					...(labelField
						? (['area', 'line'] as const).map((kind) => (
								<Layer
									key={`${circle}-label-${kind}`}
									id={`${circle}-label-${kind}`}
									type="symbol"
									beforeId={beforeId}
									source-layer={sourceLayer}
									filter={labelFilter(kind, ['!=', labelField, ''])}
									layout={
										kind === 'line'
											? lineLabelLayout(labelField)
											: areaLabelLayout(labelField, radius)
									}
									paint={LABEL_PAINT}
								/>
							))
						: []),
				]
			})}
		</MapSource>
	)
}
