import { useEffect, useRef, useState } from 'react'

import type { LocationReading } from '../lib/location/types'
import {
	SELF_MARKER_UPDATE_INTERVAL_MS,
	type SelfMarkerFeatureProperties,
	type SelfMarkerMemo,
	buildSelfMarkerFeatureCollection,
	computeSelfMarkerRotation,
	nextSelfMarkerMemo,
} from '../lib/self-marker-feature'
import { useAnimatedPosition } from './useAnimatedPosition'
import { useIntervalWhenActive } from './useIntervalWhenActive'

interface Props {
	lastReading: LocationReading | null
	navigationMode: boolean
	// The fused, smoothed heading (GPS course in motion, magnetometer at rest),
	// from useSelfMarkerAnimation, which owns that pipeline.
	selfHeading: number | null
}

// The throttled bridge from live position/heading into the
// self-marker's own GeoJSONSource `data` prop (ticket's own 2026-08-08 audit
// comment: "use-self-marker-source.ts" — position animée → bridge throttlé
// (refs + timer ~10 Hz) → GeoJSON self-marker). Extracted out of MapScreen's
// own body as one concern; `bearing` is returned too since both the Camera's
// own bearing prop and this bridge's own rotation derive from it.
export function useSelfMarkerSource({ lastReading, navigationMode, selfHeading }: Props): {
	bearing: number
	selfMarkerGeoJSON: GeoJSON.FeatureCollection<GeoJSON.Point, SelfMarkerFeatureProperties>
} {
	// The same fused, smoothed heading drives both the camera's own bearing in
	// Navigation mode (heading-up) and the self-marker's rotation in every
	// mode — computed once, unconditionally.
	const bearing = navigationMode ? (selfHeading ?? 0) : 0
	// The viewport-aligned marker's own rotation is the heading minus
	// whatever bearing the camera already accounts for (0 in heading-up, raw
	// heading in north-up). Pure helper so both modes are unit-tested.
	const selfMarkerRotation = computeSelfMarkerRotation(selfHeading, bearing)

	// Only the self-marker's own *visual* position is animated: distance/
	// arrival calculations, the accuracy circle, and the camera's own center
	// all keep reading `lastReading` directly, the real (not eased) GPS fix —
	// only where the marker is *drawn* needs smoothing over its own jump.
	const animatedSelfPosition = useAnimatedPosition(lastReading)

	// Throttled bridge from the continuous `animatedSelfPosition`/
	// `selfMarkerRotation` values above into the self-marker's GeoJSONSource
	// `data` prop: refs record whatever's most current (cheap, no re-render),
	// and a ~10Hz timer pushes a new `data` object. Feeding `animatedSelfPosition`
	// straight into JSX (as the removed ViewAnnotation did) would re-serialize
	// GeoJSON on every `Animated` frame — far more native-bridge traffic than
	// this marker's own motion needs. The `data` state's own
	// initializer reads this render's current values directly so the marker
	// appears immediately on first render, without waiting for the first timer
	// tick. The pulse ring no longer rides this source: it animates via the pulse
	// layer's `markerPulsePhase` paint constant, so there's no per-feature
	// `pulsePhase` property and no dedicated pulse timer rebuilding this GeoJSON.
	const selfMarkerPositionRef = useRef(animatedSelfPosition)
	const selfMarkerRotationRef = useRef(selfMarkerRotation)
	useEffect(() => {
		selfMarkerPositionRef.current = animatedSelfPosition
	}, [animatedSelfPosition])
	useEffect(() => {
		selfMarkerRotationRef.current = selfMarkerRotation
	}, [selfMarkerRotation])

	const [selfMarkerGeoJSON, setSelfMarkerGeoJSON] = useState(() =>
		buildSelfMarkerFeatureCollection(animatedSelfPosition, selfMarkerRotation),
	)

	// Dedup so a stationary Moyen stops re-uploading identical geometry 10×/s:
	// `nextSelfMarkerMemo` returns the same collection reference when neither position nor
	// rotation changed, so only a real move pushes new state. The memo lives in a ref
	// (not React state) so a same-value tick triggers no render at all.
	// `useIntervalWhenActive`'s own immediate-tick guarantee is what reflects the current
	// position on the first frame back in the foreground, rather than leaving the marker
	// frozen on its pre-background spot until the next beat.
	const selfMarkerMemoRef = useRef<SelfMarkerMemo | null>(null)
	useIntervalWhenActive(() => {
		const memo = nextSelfMarkerMemo(
			selfMarkerMemoRef.current,
			selfMarkerPositionRef.current,
			selfMarkerRotationRef.current,
		)
		if (memo === selfMarkerMemoRef.current) return
		selfMarkerMemoRef.current = memo
		setSelfMarkerGeoJSON(memo.collection)
	}, SELF_MARKER_UPDATE_INTERVAL_MS)

	return { bearing, selfMarkerGeoJSON }
}
