import type { MapMouseEvent } from 'maplibre-gl'
import { useEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Layer, Marker, type MarkerDragEvent, Source, useMap } from 'react-map-gl/maplibre'

import {
	type ImagePlacement,
	type Point,
	containsPoint,
	initialPlacement,
	placementCorners,
	rotateTowards,
	rotationHandle,
	scaleFromCorner,
	toMercator,
	translatePlacement,
} from '@/lib/layer-tree/image-placement'

import type { useImagePlacement } from './use-image-placement'

type PlacementSession = ReturnType<typeof useImagePlacement>

// The outline's green: the forest of the layer palette, close to the brand's primary.
const OUTLINE_COLOR = '#2f6b3a'
const IMAGE_LAYER = 'image-placement-layer'
const OUTLINE_LAYER = 'image-placement-outline-layer'
// Stacked over the other rasters, still under the operational layers.
export const PLACEMENT_LAYER_IDS = [IMAGE_LAYER, OUTLINE_LAYER]

function mercatorOf(event: { lngLat: { lng: number; lat: number } }): Point {
	return toMercator([event.lngLat.lng, event.lngLat.lat])
}

// Dragging the image itself moves it; anywhere else the map pans as usual. Once
// pressed, the drag follows the pointer on the window, so a release anywhere ends
// it, and each move is measured from where the drag started.
function useBodyDrag(session: PlacementSession, placementRef: { current: ImagePlacement | null }) {
	const { current: map } = useMap()
	const active = session.draft !== null
	const { update } = session
	useEffect(() => {
		const mapInstance = map?.getMap()
		if (!mapInstance || !active) return
		const canvas = mapInstance.getCanvas()
		const pointAt = (event: MouseEvent): Point => {
			const rect = canvas.getBoundingClientRect()
			const lngLat = mapInstance.unproject([event.clientX - rect.left, event.clientY - rect.top])
			return toMercator([lngLat.lng, lngLat.lat])
		}
		let stop: (() => void) | null = null
		const onDown = (event: MapMouseEvent) => {
			// A press on a corner or on the handle reaches the map too: that one scales or turns.
			if ((event.originalEvent.target as Element | null)?.closest('.maplibregl-marker')) return
			const start = placementRef.current
			const from = mercatorOf(event)
			if (!start || !containsPoint(start, from)) return
			// Keeps the map from panning under the pointer.
			event.preventDefault()
			canvas.style.cursor = 'grabbing'
			const onMove = (move: MouseEvent) => {
				const point = pointAt(move)
				update({ placement: translatePlacement(start, [point[0] - from[0], point[1] - from[1]]) })
			}
			const onUp = () => stop?.()
			stop = () => {
				window.removeEventListener('mousemove', onMove)
				window.removeEventListener('mouseup', onUp)
				canvas.style.cursor = ''
				stop = null
			}
			window.addEventListener('mousemove', onMove)
			window.addEventListener('mouseup', onUp)
		}
		const onHover = (event: MapMouseEvent) => {
			if (stop) return
			const placement = placementRef.current
			canvas.style.cursor = placement && containsPoint(placement, mercatorOf(event)) ? 'move' : ''
		}
		mapInstance.on('mousedown', onDown)
		mapInstance.on('mousemove', onHover)
		return () => {
			stop?.()
			mapInstance.off('mousedown', onDown)
			mapInstance.off('mousemove', onHover)
			canvas.style.cursor = ''
		}
	}, [map, active, update, placementRef])
}

// A new image appears in the middle of what the map shows.
function useCentreNewImage(session: PlacementSession) {
	const { current: map } = useMap()
	const { draft, update } = session
	const needsCentre = draft !== null && draft.placement === null
	useEffect(() => {
		if (!map || !draft || !needsCentre) return
		const bounds = map.getBounds()
		const northWest = toMercator([bounds.getWest(), bounds.getNorth()])
		const southEast = toMercator([bounds.getEast(), bounds.getSouth()])
		const centre = map.getCenter()
		update({
			placement: initialPlacement(
				{
					center: toMercator([centre.lng, centre.lat]),
					width: southEast[0] - northWest[0],
					height: southEast[1] - northWest[1],
				},
				draft.pixelWidth,
				draft.pixelHeight,
			),
		})
	}, [map, draft, needsCentre, update])
}

// The Image calée being placed, on the map: the image at
// the opacity chosen in the tab, its outline, a square at each corner to
// scale it and a round handle above it to turn it.
export function MapImagePlacement({ session }: { session: PlacementSession }) {
	const { t } = useTranslation()
	const draft = session.draft
	const placement = draft?.placement ?? null
	const placementRef = useRef(placement)
	placementRef.current = placement
	useBodyDrag(session, placementRef)
	useCentreNewImage(session)

	const corners = useMemo(() => (placement ? placementCorners(placement) : null), [placement])
	if (!draft || !placement || !corners) return null
	const handle = rotationHandle(placement)
	const update = session.update
	const [topLeft, topRight] = corners
	const topMiddle = [(topLeft[0] + topRight[0]) / 2, (topLeft[1] + topRight[1]) / 2]
	// The rectangle, and the stem from the top edge to the rotation handle.
	const outline = {
		type: 'Feature' as const,
		properties: {},
		geometry: {
			type: 'MultiLineString' as const,
			coordinates: [
				[...corners, corners[0]],
				[topMiddle, handle],
			],
		},
	}

	return (
		<>
			<Source id="image-placement-source" type="image" url={draft.imageUrl} coordinates={corners}>
				<Layer
					id={IMAGE_LAYER}
					type="raster"
					paint={{ 'raster-opacity': draft.opacity / 100, 'raster-fade-duration': 0 }}
				/>
			</Source>
			<Source id="image-placement-outline" type="geojson" data={outline}>
				<Layer
					id={OUTLINE_LAYER}
					type="line"
					paint={{ 'line-color': OUTLINE_COLOR, 'line-width': 2 }}
				/>
			</Source>
			{corners.map(([lng, lat], index) => (
				<Marker
					// The four corners keep their identity while dragged.
					// biome-ignore lint/suspicious/noArrayIndexKey: a corner is its index.
					key={index}
					longitude={lng}
					latitude={lat}
					draggable
					onDrag={(event: MarkerDragEvent) =>
						update({ placement: scaleFromCorner(placement, index, mercatorOf(event)) })
					}
				>
					<div
						aria-label={t('workspace.layersPanel.imagePlacement.corner')}
						className="size-3.5 cursor-nwse-resize border-2 border-primary bg-background"
					/>
				</Marker>
			))}
			<Marker
				longitude={handle[0]}
				latitude={handle[1]}
				draggable
				onDrag={(event: MarkerDragEvent) =>
					update({ placement: rotateTowards(placement, mercatorOf(event)) })
				}
			>
				<div
					aria-label={t('workspace.layersPanel.imagePlacement.rotate')}
					className="size-4 cursor-grab rounded-full border-2 border-primary bg-background"
				/>
			</Marker>
		</>
	)
}
