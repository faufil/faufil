import { useEffect, useMemo, useState } from 'react'

import { type CometPoint, buildCometFeatureCollection, pushCometPoint } from '../lib/comet-trail'
import { type HeadingSource, resolveHeadingSource, smoothBearing } from '../lib/heading-mode'
import type { LocationReading } from '../lib/location/types'
import { SELF_MARKER_PULSE_INTERVAL_MS } from '../lib/self-marker-feature'
import { useAppStateActive } from './useAppStateActive'
import { useCompassHeading } from './useCompassHeading'
import { useIntervalWhenActive } from './useIntervalWhenActive'

interface Props {
	lastReading: LocationReading | null
	navigationMode: boolean
}

interface SelfMarkerAnimationState {
	// The fused, smoothed heading (GPS course in motion, magnetometer
	// at rest): drives both the camera's own bearing in Navigation mode
	// and the self-marker's rotation in every mode.
	selfHeading: number | null
	// The dispatch/self-marker pulse ring's paint-only phase, ticked by
	// `useIntervalWhenActive` (see its own comment for why it's gated on foreground).
	markerPulsePhase: 0 | 1
	// GPS comet: the carrier's recent real fixes while navigating, already
	// turned into a FeatureCollection (see comet-trail.ts for the bounded buffer).
	cometGeoJSON: GeoJSON.FeatureCollection
}

// Three independent self-marker animations consolidated here: the fused
// heading (magnetometer/GPS + hysteresis), the pulse ring's timer, and the GPS
// comet trail. Each rests on its own already-pure/tested module (heading-mode.ts,
// comet-trail.ts) — this hook only owns the state and effects wiring them to
// MapScreen's inputs. The self-marker *position* bridge (animatedSelfPosition →
// selfMarkerGeoJSON, throttled via refs) stays in MapScreen: it's a distinct
// concern (a render-rate bridge, not an animation driven by domain state) and
// this ticket's own scope doesn't move it.
export function useSelfMarkerAnimation({
	lastReading,
	navigationMode,
}: Props): SelfMarkerAnimationState {
	// Gated on foreground via `useIntervalWhenActive`: in background
	// the Activity isn't visible, no vsync drains Fabric's mount-item queue, and
	// every tick just piles an identical geometry upload onto the Java heap until
	// a resume OOMs flushing the backlog. Nobody is looking at the marker while
	// backgrounded, so there is nothing to refresh.
	const [markerPulsePhase, setMarkerPulsePhase] = useState<0 | 1>(0)
	useIntervalWhenActive(() => {
		setMarkerPulsePhase((phase) => (phase === 0 ? 1 : 0))
	}, SELF_MARKER_PULSE_INTERVAL_MS)

	// Not gated by a heading-up mode (the triangle shows in north-up too);
	// But stopped in the background, where nobody sees the marker.
	const magnetometerHeading = useCompassHeading(useAppStateActive())
	const rawSpeed = lastReading?.speed ?? null
	const rawGpsHeading = lastReading?.heading ?? null

	// Which source is active is itself hysteretic (see heading-mode.ts):
	// only recomputed, via `useEffect`, when the raw speed/GPS course actually
	// change — not on every one of MapScreen's other re-renders (sheet
	// open/close, POI selection, viewport...), which would otherwise feed
	// `resolveHeadingSource` its own just-set output as "previous" more often
	// than a real reading arrived, an unrelated-render-driven quirk rather than
	// the hysteresis behavior itself.
	const [headingSource, setHeadingSource] = useState<HeadingSource | null>(null)
	useEffect(() => {
		setHeadingSource((previous) =>
			resolveHeadingSource({ speed: rawSpeed, gpsHeading: rawGpsHeading }, previous),
		)
	}, [rawSpeed, rawGpsHeading])
	const rawSelfHeading = headingSource === 'gps' ? rawGpsHeading : magnetometerHeading

	// Eased toward the raw target (see `smoothBearing`) only when the
	// target itself actually changes, same reasoning as `headingSource` above.
	const [selfHeading, setSelfHeading] = useState<number | null>(null)
	useEffect(() => {
		setSelfHeading((previous) => smoothBearing(previous, rawSelfHeading))
	}, [rawSelfHeading])

	// A bounded ring buffer of the carrier's recent *real* fixes, only
	// accumulated while navigating (cleared on leaving, so nothing shows or is
	// retained outside Navigation mode). Age+count bounded in comet-trail.ts —
	// memory never grows without limit.
	const [cometBuffer, setCometBuffer] = useState<CometPoint[]>([])
	useEffect(() => {
		if (!navigationMode) {
			setCometBuffer((buffer) => (buffer.length ? [] : buffer))
			return
		}
		if (!lastReading) return
		setCometBuffer((buffer) =>
			pushCometPoint(buffer, {
				lat: lastReading.lat,
				lon: lastReading.lon,
				t: lastReading.capturedAt.getTime(),
			}),
		)
	}, [navigationMode, lastReading])
	const cometGeoJSON = useMemo(() => buildCometFeatureCollection(cometBuffer), [cometBuffer])

	return { selfHeading, markerPulsePhase, cometGeoJSON }
}
