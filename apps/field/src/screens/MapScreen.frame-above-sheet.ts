import type { CameraRef, MapRef, ViewState } from '@maplibre/maplibre-react-native'
import {
	type Dispatch,
	type RefObject,
	type SetStateAction,
	useEffect,
	useRef,
	useState,
} from 'react'

import { MAP_EDGE_PX, mapCardsTop } from '../lib/map-chrome-layout'
import type { Bounds } from '../lib/offline-zone-geometry'

const SHEET_GAP_PX = 16
const FRAME_DURATION_MS = 400
// At 200 % text the sheet is tall: the frame keeps at least this much of the screen.
const MIN_FRAME_PX = 120

export interface FrameAboveSheetArgs {
	cameraRef: RefObject<CameraRef | null>
	mapRef: RefObject<MapRef | null>
	cameraFollowEnabled: boolean
	setCameraFollowEnabled: Dispatch<SetStateAction<boolean>>
	safeTop: number
	// The map's size, and how far a sheet reaches below it (tab bar, banner under the map):
	// a sheet only hides its own height minus that part.
	mapArea: { height: number; belowMap: number }
}

interface Options {
	open: boolean
	bounds: Bounds | null
	// Room kept above the frame, past the cards (the zone's tag).
	topRoom: number
}

interface Before {
	follow: boolean
	view: ViewState | null
}

// Frames `bounds` between the top row and the sheet while it is open, and on
// close gives back the view and the position follow there were before. The map stays movable.
// Returns the sheet's `onHeight`.
export function useFrameAboveSheet(args: FrameAboveSheetArgs & Options) {
	const { open, bounds, topRoom, cameraRef, mapRef, cameraFollowEnabled } = args
	const { setCameraFollowEnabled, safeTop } = args
	const [sheetHeight, setSheetHeight] = useState(0)
	const before = useRef<Before | null>(null)
	const framed = useRef(false)
	const followRef = useRef(cameraFollowEnabled)
	followRef.current = cameraFollowEnabled

	// biome-ignore lint/correctness/useExhaustiveDependencies: runs on opening and closing only; the refs and setter are stable.
	useEffect(() => {
		if (open) {
			const saved: Before = { follow: followRef.current, view: null }
			before.current = saved
			framed.current = false
			mapRef.current
				?.getViewState()
				.then((view) => {
					saved.view = view
				})
				.catch(() => {})
			setCameraFollowEnabled(false)
			return
		}
		const saved = before.current
		before.current = null
		if (!saved) return
		if (saved.follow) setCameraFollowEnabled(true)
		else if (saved.view) {
			const { center, zoom, bearing } = saved.view
			cameraRef.current?.flyTo({ center, zoom, bearing, duration: FRAME_DURATION_MS })
		}
	}, [open])

	// Once the Camera no longer follows (a follow stop would cut the move short) and
	// the sheet is measured, so the frame lands above it.
	const { height: mapHeight, belowMap } = args.mapArea
	const { west, south, east, north } = bounds ?? { west: 0, south: 0, east: 0, north: 0 }
	const hasBounds = bounds !== null
	useEffect(() => {
		if (!open || !hasBounds || framed.current || cameraFollowEnabled) return
		if (sheetHeight === 0 || mapHeight === 0) return
		framed.current = true
		const top = mapCardsTop(safeTop) + topRoom
		const hidden = Math.max(0, sheetHeight - belowMap)
		cameraRef.current?.fitBounds([west, south, east, north], {
			padding: {
				top,
				bottom: Math.min(hidden + SHEET_GAP_PX, mapHeight - top - MIN_FRAME_PX),
				left: MAP_EDGE_PX * 2,
				right: MAP_EDGE_PX * 2,
			},
			duration: FRAME_DURATION_MS,
		})
	}, [
		open,
		hasBounds,
		west,
		south,
		east,
		north,
		cameraFollowEnabled,
		sheetHeight,
		safeTop,
		topRoom,
		cameraRef,
		mapHeight,
		belowMap,
	])

	return setSheetHeight
}
