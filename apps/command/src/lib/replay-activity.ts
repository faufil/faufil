// The Rejeu activity strip: how many Moyens were moving in each slice of the
// Operation. Read from the history the replay session already holds, so it
// costs no request; the caller recomputes it when that history grows.

import { type ReplayData, positionAt } from './replay-track'

// A Moyen "moves" in a slice when its position at the end is this far from its
// position at the start. Under it, GPS jitter on a parked Moyen. Tune here.
export const MOVING_THRESHOLD_METERS = 25
export const ACTIVITY_BIN_COUNT = 120

const EARTH_RADIUS_METERS = 6_371_000

export interface ActivityBin {
	// epoch ms, [start, end)
	start: number
	end: number
	moving: number
}

// Equirectangular approximation: exact enough over the few hundred metres in play.
function distanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
	const toRad = Math.PI / 180
	const x = (lon2 - lon1) * toRad * Math.cos(((lat1 + lat2) / 2) * toRad)
	const y = (lat2 - lat1) * toRad
	return Math.sqrt(x * x + y * y) * EARTH_RADIUS_METERS
}

export function buildReplayActivity(
	data: ReplayData,
	from: number,
	to: number,
	binCount: number = ACTIVITY_BIN_COUNT,
): ActivityBin[] {
	if (to <= from || binCount <= 0) return []
	const width = (to - from) / binCount
	const bins: ActivityBin[] = []
	for (let i = 0; i < binCount; i++) {
		const start = from + i * width
		const end = i === binCount - 1 ? to : from + (i + 1) * width
		bins.push({ start, end, moving: countMoving(data, start, end) })
	}
	return bins
}

function countMoving(data: ReplayData, start: number, end: number): number {
	let moving = 0
	for (const track of data.tracks) {
		// No sample at the start: the Moyen wasn't tracked yet, its first fix isn't a move.
		const before = positionAt(track, start)
		const after = before ? positionAt(track, end) : null
		if (!before || !after) continue
		if (distanceMeters(before.lat, before.lon, after.lat, after.lon) > MOVING_THRESHOLD_METERS) {
			moving++
		}
	}
	return moving
}

// Moyens moving in the slice holding `at`; the live edge belongs to the last slice.
export function movingAt(bins: ReadonlyArray<ActivityBin>, at: number): number {
	const first = bins[0]
	const last = bins[bins.length - 1]
	if (!first || !last || at < first.start || at > last.end) return 0
	const width = (last.end - first.start) / bins.length
	const index = Math.min(bins.length - 1, Math.floor((at - first.start) / width))
	return bins[index]?.moving ?? 0
}
