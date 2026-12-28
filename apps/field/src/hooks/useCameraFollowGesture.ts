import type { ViewStateChangeEvent } from '@maplibre/maplibre-react-native'
import { type RefObject, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { NativeSyntheticEvent } from 'react-native'

import { haversineDistanceMeters } from '../lib/geo'
import type { MapViewport } from '../lib/offline-zone-edge'
import type { AimedPosition } from '../lib/poi-creation-flow'
import { type ScaleBarInfo, computeScaleBar, metersPerPixel } from '../lib/scale-bar'

// Max ground-space budget a scale bar can visually claim before its
// label starts crowding the map; picked to sit comfortably below the
// smallest tested viewport width, not derived from any design spec value.
const SCALE_BAR_MAX_WIDTH_PX = 90

// Pixel threshold below which onRegionIsChanging's continuous
// mid-gesture stream must NOT disengage camera follow: without it, a hand
// tremor or a tap that barely slides a couple pixels would read as "the user
// chose to look elsewhere" and drop a follow they never meant to cancel. Only
// gates translation — a zoom/rotation gesture disengages immediately,
// threshold-free (see evaluateManualGesture).
const MANUAL_PAN_DISENGAGE_PX = 20

// The view the last move settled on, from `onRegionDidChange`: the scale
// bar reads `zoom` and the latitude, the offline map's limit all of it.
type MapViewportState = MapViewport

// The viewport captured at the first frame of an in-progress manual
// gesture, so a later frame can measure how far it has since travelled (see
// `evaluateManualGesture`/`panGestureOriginRef` below).
interface PanGestureOrigin {
	lat: number
	lon: number
	zoom: number
	bearing: number
}

interface Props {
	// A newly *located* target (a fresh object reference, even for the
	// same id re-tapped) re-arms follow — see the effect below.
	locatedAsset: unknown
	locatedPoi: unknown
	// What the reticle is pointing at, updated on every region change.
	// A ref (MapScreen's own), not state owned here: it changes on every frame
	// of a pan and nothing renders from it.
	aimedCenterRef: RefObject<AimedPosition>
}

// Camera auto-follow and the manual-pan-disengage gesture
// detection that turns it off, extracted out of MapScreen's own body as one
// concern: the declarative Camera's `center` prop re-centers on every new
// value (a live position fix, or a located target that keeps moving), which
// is annoying once the user has manually panned away — this hook is the one
// place that decides whether a given map gesture counts as "the user chose
// to look elsewhere" (see evaluateManualGesture's own comment on the pixel
// threshold and the two-caller isMidGesture distinction).
export function useCameraFollowGesture({ locatedAsset, locatedPoi, aimedCenterRef }: Props) {
	const { language } = useTranslation().i18n
	// Default on (matches today's behavior on first launch), turned off
	// the moment a real user gesture is detected (`userInteraction: true`, as
	// opposed to this same Camera's own programmatic moves) — by
	// `handleRegionIsChanging` mid-gesture, or by `handleRegionDidChange` once
	// it settles (see both below for why mid-gesture detection is the
	// one that actually matters) — turned back on by `onManualRecenter` below
	// or by a *newly selected* "Localiser" target (a deliberate ask to jump
	// there) — but not by that same target simply moving while still located,
	// which is exactly the annoying case to avoid.
	const [cameraFollowEnabled, setCameraFollowEnabled] = useState(true)
	// The viewport captured at the first frame of an in-progress manual
	// gesture (`handleRegionIsChanging`'s own continuous stream), used to
	// measure how far a pan has travelled since. null whenever no gesture is
	// currently under way, so the next gesture's first frame re-baselines
	// instead of comparing against a stale, already-ended one — cleared on
	// every settle (`handleRegionDidChange`) and every re-arm below.
	const panGestureOriginRef = useRef<PanGestureOrigin | null>(null)

	useEffect(() => {
		// Indexed on the object *reference*, not a derived id: MainTabs
		// rebuilds a fresh `{ id, name, crewUserIds }`/`{ id, lat, lon }` on
		// every "Localiser" press, even re-tapping the same already-located
		// target, and that repeat tap must still re-arm follow and recenter —
		// a derived id wouldn't change and this effect wouldn't re-fire.
		if (locatedAsset || locatedPoi) {
			setCameraFollowEnabled(true)
			panGestureOriginRef.current = null
		}
	}, [locatedAsset, locatedPoi])

	// A deliberate manual recenter (the "centrer sur ma position" FAB)
	// re-arms follow and clears any stale gesture baseline, same as a newly
	// located target above.
	function onManualRecenter() {
		setCameraFollowEnabled(true)
		panGestureOriginRef.current = null
	}

	// The one decision "has this gesture earned a follow disengage yet"
	// lives here, shared by both `handleRegionIsChanging` (fires continuously
	// *during* a gesture) and `handleRegionDidChange` (fires once it's fully
	// settled — finger up + inertia). Measured against `panGestureOriginRef`,
	// the viewport at the gesture's own first frame:
	// - a translation only disengages once it exceeds MANUAL_PAN_DISENGAGE_PX
	//   (a hand tremor or a tap sliding a couple pixels shouldn't count);
	// - a zoom/rotation counts as deliberate the instant it's detected, no
	//   threshold at all (§3 of the ticket).
	// Calling this from `handleRegionIsChanging` is what actually fixes the
	// bug: without it, a fresh position landing mid-gesture recenters the
	// Camera under the user's finger before `handleRegionDidChange` ever gets
	// a chance to disengage it — from the outside, the pan looked like it did
	// nothing. Calling it again from `handleRegionDidChange` is not a
	// redundant fallback that skips the threshold — it re-evaluates the exact
	// same test against the gesture's *final* resting position, so a genuinely
	// short drag still never disengages, even on settle.
	// `isMidGesture` distinguishes the two callers for the one case they
	// disagree on — no baseline yet recorded:
	// - from `handleRegionIsChanging` (`isMidGesture: true`), that just means
	//   this is the gesture's first frame — record it and wait, there's
	//   nothing to compare against yet.
	// - from `handleRegionDidChange` (`isMidGesture: false`) with no baseline
	//   means no mid-gesture frame was ever observed for this gesture (a
	//   platform/version that doesn't emit onRegionIsChanging, or a gesture
	//   too brief to produce one) — there's no pixel measurement possible, so
	//   this falls back to the older rule: any user gesture at settle
	//   disengages outright. This is also what keeps the older follow
	//   tests green — they simulate a pan via a single onRegionDidChange
	//   call, with no onRegionIsChanging preamble.
	function evaluateManualGesture(nativeEvent: ViewStateChangeEvent, isMidGesture: boolean) {
		const { zoom, center, bearing, userInteraction } = nativeEvent
		if (!userInteraction) {
			// A programmatic move (this same Camera's own flyTo/declarative
			// recenter), not a gesture — clear the baseline so the *next* real
			// gesture's first frame starts fresh instead of comparing against
			// whatever gesture last ran.
			panGestureOriginRef.current = null
			return
		}
		if (!cameraFollowEnabled) return

		const origin = panGestureOriginRef.current
		if (!origin) {
			if (isMidGesture) {
				// First frame of a fresh gesture — record the baseline, nothing
				// to compare against yet.
				panGestureOriginRef.current = { lat: center[1], lon: center[0], zoom, bearing }
				return
			}
			setCameraFollowEnabled(false)
			return
		}

		if (zoom !== origin.zoom || bearing !== origin.bearing) {
			setCameraFollowEnabled(false)
			return
		}

		const panDistanceMeters = haversineDistanceMeters(
			{ lat: origin.lat, lon: origin.lon },
			{ lat: center[1], lon: center[0] },
		)
		const panDistancePx = panDistanceMeters / metersPerPixel(zoom, center[1])
		if (panDistancePx > MANUAL_PAN_DISENGAGE_PX) setCameraFollowEnabled(false)
	}

	function handleRegionIsChanging(event: NativeSyntheticEvent<ViewStateChangeEvent>) {
		evaluateManualGesture(event.nativeEvent, true)
	}

	// `null` until the map reports its first real viewport (Camera's own `zoom` prop
	// is never read back), so the scale bar has nothing to guess at before that. Verified
	// against MapLibre RN's native source: `onRegionDidChange` fires once the initial
	// `Camera` settle completes on both platforms (Android's `addOnCameraIdleListener` in
	// `MLRNMapView.kt`, iOS's `-mapView:regionDidChangeWithReason:` in `MLRNMapView.m`).
	const [mapViewport, setMapViewport] = useState<MapViewportState | null>(null)
	const scaleBar: ScaleBarInfo | null = mapViewport
		? computeScaleBar(mapViewport.zoom, mapViewport.center[1], SCALE_BAR_MAX_WIDTH_PX, language)
		: null

	function handleRegionDidChange(event: NativeSyntheticEvent<ViewStateChangeEvent>) {
		const { zoom, center, bearing } = event.nativeEvent
		setMapViewport({ zoom, center: [center[0], center[1]], bearing })
		// What the reticle is pointing at. A ref, not state: it changes on every
		// frame of a pan and nothing renders from it; it is read once, when a type is
		// chosen.
		aimedCenterRef.current = { lat: center[1], lon: center[0] }
		evaluateManualGesture(event.nativeEvent, false)
		// The gesture (if any) has now settled; the *next*
		// `handleRegionIsChanging` frame starts a fresh baseline rather than
		// comparing against this one's already-ended gesture. Cleared after
		// evaluating above, not before — the evaluation still needs this
		// gesture's own origin to judge its final resting position.
		panGestureOriginRef.current = null
	}

	return {
		cameraFollowEnabled,
		setCameraFollowEnabled,
		onManualRecenter,
		handleRegionIsChanging,
		handleRegionDidChange,
		scaleBar,
		viewport: mapViewport,
	}
}
