import { computeNextManeuver } from '@faufil/domain'
import { useEffect, useMemo, useRef, useState } from 'react'

import { useAnnounceRouteDeviation } from '../components/RouteDeviationBanner'
import { resolveCameraFramingStop } from '../lib/camera-stop'
import { resolveOperationMapFraming } from '../lib/initial-map-framing'
import type { LocationReading } from '../lib/location/types'
import { selectRouteTraceGeoJSON } from '../lib/map-screen-geometry'
import { type RouteDeviation, findRouteDeviation } from '../lib/route-deviation'
import type { MapScreenData } from './MapScreen.data'

// Navigation mode lives in its own hook, resume included.
export { useNavigationMode } from '../hooks/useNavigationMode'

interface MyRouteInputs {
	routes: MapScreenData['poiAssignmentRoutes']
	myDestinationId: string | undefined
	lastReading: LocationReading | null
	navigationMode: boolean
	offline: boolean // Off the route without network: no new route can come
}

interface MyRoute {
	routeTraceGeoJSON: GeoJSON.FeatureCollection
	isMyRouteComputing: boolean
	nextManeuver: ReturnType<typeof computeNextManeuver>
	deviation: RouteDeviation | null // While navigating, off the route without network
}

// Everything the map shows about the caller's own route.
export function useMyRoute({
	routes,
	myDestinationId,
	lastReading,
	navigationMode,
	offline,
}: MyRouteInputs): MyRoute {
	// Deviation off this polyline is detected server-side
	// (`recheckPoiAssignmentForDispatchedAssetDeviation`); only the masked trace is built here.
	// Memoized so the route polyline — potentially thousands of coords, and
	// re-truncated against `lastReading` by `computeRouteProgress` on every call —
	// is rebuilt and re-uploaded to MapLibre only when the route, destination, or
	// position actually changes, not on every ~60 Hz render. This is the single
	// heaviest source and the prime OOM suspect.
	const routeTraceGeoJSON = useMemo(
		() => selectRouteTraceGeoJSON(routes, myDestinationId, lastReading ?? undefined),
		[routes, myDestinationId, lastReading],
	)
	const myRoutes = (routes ?? []).filter((route) => route.poiAssignmentId === myDestinationId)
	// The trace above already only draws a `status: 'ok'` route, so a
	// `computing` one renders no line; this surfaces that transient state explicitly
	// instead of leaving the line silently absent while a (re)computation is in flight.
	const isMyRouteComputing = myRoutes.some((route) => route.status === 'computing')
	// Navigation-mode "next instruction": the upcoming ORS maneuver + how far
	// to it, computed from the caller's own live position against the same 'ok' route
	// the trace is drawn from. Only while navigating (the banner is Navigation-mode
	// only); null whenever there's no position, no 'ok' route, or the route carried
	// no steps (nautical/aerial, ORS unavailable) — the banner simply doesn't render.
	const myOkRoute = navigationMode ? myRoutes.find((route) => route.status === 'ok') : undefined
	const geometry = myOkRoute?.geometry
	const wasOff = useRef(false)
	const deviation = useMemo(
		() => findRouteDeviation({ geometry, position: lastReading, offline, wasOff: wasOff.current }),
		[geometry, lastReading, offline],
	)
	wasOff.current = deviation !== null
	useAnnounceRouteDeviation(deviation !== null)
	const nextManeuver =
		!deviation && geometry && myOkRoute?.steps && lastReading
			? computeNextManeuver(geometry, myOkRoute.steps, lastReading)
			: null
	return { routeTraceGeoJSON, isMyRouteComputing, nextManeuver, deviation }
}

interface CameraFramingInputs {
	data: Pick<MapScreenData, 'operation' | 'moyens' | 'poisWithCoords'>
	locatedAsset: { id: string } | null
	locatedPoi: { id: string; lat: number; lon: number } | null
	lastReading: LocationReading | null
	navigationMode: boolean
	cameraFollowEnabled: boolean
}

export function useCameraFraming({
	data: { operation, moyens, poisWithCoords },
	locatedAsset,
	locatedPoi,
	lastReading,
	navigationMode,
	cameraFollowEnabled,
}: CameraFramingInputs) {
	// The located Asset's own Moyen marker, matched directly by `assetId`. If
	// the Asset has no computed position yet (crew not reporting), this resolves to
	// `undefined` and the Camera simply keeps its existing default framing — the
	// "clean no-op" the acceptance criteria asks for, not a special-cased failure path.
	const locatedMoyen = locatedAsset
		? (moyens ?? []).find((moyen) => moyen.assetId === locatedAsset.id)
		: undefined
	// first-load camera framing: before any GPS fix is received,
	// frame on the Opération's own declared Périmètre, then its Moyens/POI,
	// instead of leaving the Camera's center/zoom unset — which otherwise falls
	// back to MapLibre's own hardcoded (0, 0) world view (the reported "planète
	// entière" complaint). Once lastReading exists, the priority chain always
	// prefers it over this, so this never applies past first launch.
	const operationFraming = resolveOperationMapFraming({
		perimeter: operation?.perimeter,
		points: [
			...(moyens ?? []).map((moyen) => ({ lat: moyen.lat, lon: moyen.lon })),
			...poisWithCoords.map((poi) => ({ lat: poi.lat, lon: poi.lon })),
		],
	})
	// Single source of truth for the Camera's declarative center/
	// zoom/bounds (resolveCameraFramingStop, lib/camera-stop.ts). Deliberately
	// independent of `cameraFollowEnabled` — that gate is applied once, at the
	// `cameraStop` below — so this same resolved value also serves as the
	// single source of truth for "is there anything real to frame on at all",
	// which must NOT depend on whether the user has since panned away.
	const framingStop = resolveCameraFramingStop({
		locatedPoi,
		locatedMoyen,
		lastReading,
		navigationMode,
		operationFraming,
	})
	// True once `framingStop` has resolved to something real at least once.
	// While it's still false, mounting the map would leave the Camera empty (the (0, 0)
	// world view). Latched, not live: once a real map is showing, it must never be
	// pulled back behind the acquisition placeholder just because e.g. the Opération's
	// last Moyen goes out of range — `computeMapFraming` reverting to 'none' is meant
	// to be transient (see its own comment), not a reason to hide an already-shown map.
	const hasResolvableFraming = Object.keys(framingStop).length > 0
	const [hasEverHadResolvableFraming, setHasEverHadResolvableFraming] =
		useState(hasResolvableFraming)
	useEffect(() => {
		if (hasResolvableFraming) setHasEverHadResolvableFraming(true)
	}, [hasResolvableFraming])
	// Once the user has manually panned away, nothing here forces the
	// camera back, not even the first-load framing.
	return { cameraStop: cameraFollowEnabled ? framingStop : {}, hasEverHadResolvableFraming }
}
