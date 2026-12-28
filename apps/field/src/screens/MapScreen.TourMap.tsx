import { remainingRouteProgress } from '@faufil/domain'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import type { MarkerFeatureProperties } from '../lib/marker-feature'
import type { Bounds } from '../lib/offline-zone-geometry'
import { buildTourFigures, stepDetailParts, totalsParts } from '../lib/tour-figures'
import { type TourMarks, withTourMarks } from '../lib/tour-marker'
import { type TourTrace, buildTourTraceGeoJSON } from '../lib/tour-trace'
import { type TourItem, type TourView, distanceLabel } from '../lib/tour-view'
import { joinStatusParts } from '../lib/trip-status'
import { useTRPC } from '../lib/trpc'
import { mapColors } from '../theme/map-colors'
import { MapScreenTourLayers } from './MapScreen.TourLayers'
import { type FrameAboveSheetArgs, useFrameAboveSheet } from './MapScreen.frame-above-sheet'

type Point = { lat: number; lon: number }
type MarkerCollection = GeoJSON.FeatureCollection<GeoJSON.Point, MarkerFeatureProperties>

export interface TourMapArgs {
	operationId: string
	view: TourView
	// The Tournée is on screen (a Moyen, a Tournée in progress).
	shown: boolean
	sheetOpen: boolean
	lastReading: Point | null
	navigationMode: boolean
	typeOfPoi: (poiId: string) => { color: string } | undefined
	frame: FrameAboveSheetArgs
}

const NO_MARKS: TourMarks = new Map()
// Room between the cards and the framed Tournée.
const FRAME_TOP_ROOM_PX = 16
const BOUNDS_ROOM_DEGREES = 0.001

// The Tournée on the map: its planned legs (`tour.list`), the trip in progress
// (`poiAssignment.listRoutes`), the ranks on its POI, its figures, and the view that frames it
// above its sheet. The three queries are the ones the screen already polls (a cache hit).
export type TourMap = ReturnType<typeof useTourMap>

export function useTourMap(args: TourMapArgs) {
	const { operationId, view, shown, sheetOpen, lastReading, navigationMode } = args
	const trpc = useTRPC()
	const { t, i18n } = useTranslation()
	const { data: tours } = useQuery(trpc.tour.list.queryOptions({ operationId }))
	const { data: pois } = useQuery(trpc.poi.list.queryOptions({ operationId }))
	const { data: routes } = useQuery(trpc.poiAssignment.listRoutes.queryOptions({ operationId }))
	const assetId = useQuery(trpc.assignment.myCurrent.queryOptions({ operationId })).data?.assetId
	const legs = tours?.find((tour) => tour.assetId === assetId)?.legs ?? null

	const points = useMemo(() => {
		const map = new Map<string, Point>()
		for (const poi of pois ?? []) {
			if (poi.lat !== null && poi.lon !== null) map.set(poi.id, { lat: poi.lat, lon: poi.lon })
		}
		return map
	}, [pois])

	const head = view.items.find((item) => item.state === 'current')
	const route = routes?.find((candidate) => candidate.poiAssignmentId === head?.dispatchId)
	const progress = head ? remainingRouteProgress(route, lastReading) : null
	const figures = buildTourFigures({ view, legs, currentTrip: progress, position: lastReading })

	// Rebuilt when the Tournée changes, not on every position: the Moyen only matters to a first
	// leg without a path, drawn from it.
	const first = view.items.find((item) => item.stopId !== null)
	const firstLeg = legs?.find((leg) => leg.poiId === first?.poiId)
	const fromMoyen = !view.items.some((item) => item.stopId === null)
	const from = fromMoyen && firstLeg?.status === 'unreachable' ? lastReading : null
	// The trip in progress without a path (projected without network) is a straight line.
	const trip = route && route.status !== 'ok' ? route.geometry : null
	const traceKey = JSON.stringify([
		navigationMode,
		view.items.map((i) => [i.stopId, i.poiId]),
		from,
		trip,
	])
	// biome-ignore lint/correctness/useExhaustiveDependencies: `traceKey` stands for the items, the position, the mode and the trip.
	const trace = useMemo(
		() => buildTourTraceGeoJSON({ items: view.items, legs, points, from, navigationMode, trip }),
		[traceKey, legs, points],
	)

	// The same object while no rank, state or Type color changes, so the markers are not rebuilt
	// on every render; a Type changed at the PC still recolors its numbers.
	const fresh = shown ? buildMarks(view.items, args.typeOfPoi) : NO_MARKS
	const marksKey = JSON.stringify([...fresh])
	// biome-ignore lint/correctness/useExhaustiveDependencies: `marksKey` stands for the marks' content.
	const marks = useMemo(() => fresh, [marksKey])
	type Marked = { input: MarkerCollection; marks: TourMarks; output: MarkerCollection }
	const marked = useRef<Marked | null>(null)

	const framing = sheetOpen && shown
	// biome-ignore lint/correctness/useExhaustiveDependencies: framed once, on opening.
	const bounds = useMemo(() => (framing ? boundsOf(trace, view.items, points) : null), [framing])
	const onSheetHeight = useFrameAboveSheet({
		...args.frame,
		open: framing,
		bounds,
		topRoom: FRAME_TOP_ROOM_PX,
	})

	const language = i18n.language
	return {
		sheet: { figures, onHeight: onSheetHeight },
		headRank: shown ? (head?.rank ?? null) : null, // on the card of the trip in progress
		stripSummary: joinStatusParts(totalsParts(figures.totals, t, language, { points: true })),
		layers: shown ? <MapScreenTourLayers trace={trace} /> : null,
		// The marker collection with the ranks, the same object while neither changes: a new
		// collection per render once crashed the map (see MapScreen's marker memo).
		markers(input: MarkerCollection): MarkerCollection {
			const cached = marked.current
			if (cached?.input === input && cached.marks === marks) return cached.output
			const output = withTourMarks(input, marks)
			marked.current = { input, marks, output }
			return output
		},
		// « Suivant · 680 m · 23 min » on the card of the next POI, by the paths when known.
		nextLabels(item: TourItem) {
			const step = figures.steps.get(item.key)
			if (step?.kind !== 'route') return { distance: distanceLabel(item, language), eta: null }
			const [distance, eta] = stepDetailParts(step, t, language)
			return { distance: distance ?? null, eta: eta ?? null }
		},
	}
}

function buildMarks(items: readonly TourItem[], typeOf: TourMapArgs['typeOfPoi']) {
	const marks = new Map<string, { rank: number; current: boolean; color: string }>()
	for (const item of items) {
		if (item.state === 'reached' || !item.poiId) continue
		const color = typeOf(item.poiId)?.color ?? mapColors.untypedPoi
		marks.set(item.poiId, { rank: item.rank, current: item.state === 'current', color })
	}
	return marks
}

// The whole Tournée: its legs and the POI still ahead.
function boundsOf(
	trace: TourTrace,
	items: readonly TourItem[],
	points: ReadonlyMap<string, Point>,
) {
	const coordinates = trace.features.flatMap((feature) => feature.geometry.coordinates)
	for (const item of items) {
		const point = item.state !== 'reached' && item.poiId ? points.get(item.poiId) : undefined
		if (point) coordinates.push([point.lon, point.lat])
	}
	if (coordinates.length === 0) return null
	// A little room around, so a Tournée of one point is not framed at the closest zoom.
	const bounds: Bounds = { west: 180, south: 90, east: -180, north: -90 }
	for (const [lon, lat] of coordinates) {
		bounds.west = Math.min(bounds.west, lon - BOUNDS_ROOM_DEGREES)
		bounds.east = Math.max(bounds.east, lon + BOUNDS_ROOM_DEGREES)
		bounds.south = Math.min(bounds.south, lat - BOUNDS_ROOM_DEGREES)
		bounds.north = Math.max(bounds.north, lat + BOUNDS_ROOM_DEGREES)
	}
	return bounds
}
