// The replay engine's pure half. A session loads the whole history
// once (`replay.track`); everything shown at T (marker, trail, crew) is read from that
// one dataset, so they move together and moving T costs no request. Every read here is
// a binary search plus a prefix: nothing proportional to the history on each frame.

type LonLat = [number, number]

export interface ReplayTrackColumns {
	assetId: string
	// epoch ms of `capturedAt`, ascending
	t: number[]
	lat: number[]
	lon: number[]
	heading: (number | null)[]
}

export interface ReplayAssignment {
	assetId: string
	userId: string
	userName: string
	startedAt: number
	endedAt: number | null
}

export interface ReplayTrackResponse {
	tracks: ReplayTrackColumns[]
	assignments: ReplayAssignment[]
	truncated: boolean
}

export interface ReplayTrack extends ReplayTrackColumns {
	// The whole line of the Moyen, built once per load; a frame only takes a prefix.
	coordinates: LonLat[]
}

export interface ReplayData {
	tracks: ReplayTrack[]
	assignments: ReplayAssignment[]
	truncated: boolean
}

// What the map draws at T. `positions`: last-known ≤ T per Moyen (a Moyen with no
// sample ≤ T is absent); `trails`: each line up to that same sample.
export interface ReplayMapState {
	positions: { assetId: string; lat: number; lon: number; heading: number | null; at: number }[]
	crew: { assetId: string; userId: string; userName: string }[]
	trails: { assetId: string; coordinates: LonLat[] }[]
	tracks?: ReadonlyArray<ReplayTrack> // Whole lines, the same array all session long
}

export const EMPTY_REPLAY_STATE: ReplayMapState = { positions: [], crew: [], trails: [] }

function withCoordinates(track: ReplayTrackColumns): ReplayTrack {
	const coordinates: LonLat[] = new Array(track.t.length)
	for (let i = 0; i < track.t.length; i++) {
		coordinates[i] = [track.lon[i] as number, track.lat[i] as number]
	}
	return { ...track, coordinates }
}

export function toReplayData(response: ReplayTrackResponse): ReplayData {
	return {
		tracks: response.tracks.map(withCoordinates),
		assignments: response.assignments,
		truncated: response.truncated,
	}
}

// Appends a delta load ([previous bound, now]) at the end of each Moyen's columns.
// The delta's lower bound is inclusive, so a sample already held is skipped by time.
// Assignments are sent whole on every load: the delta's set replaces the old one.
export function appendReplayData(base: ReplayData, delta: ReplayTrackResponse): ReplayData {
	const tracks = new Map(base.tracks.map((track) => [track.assetId, track]))
	for (const extra of delta.tracks) {
		const current = tracks.get(extra.assetId)
		if (!current) {
			tracks.set(extra.assetId, withCoordinates(extra))
			continue
		}
		const lastT = current.t[current.t.length - 1] ?? Number.NEGATIVE_INFINITY
		const from = extra.t.findIndex((t) => t > lastT)
		if (from === -1) continue
		const tail = withCoordinates({
			assetId: extra.assetId,
			t: extra.t.slice(from),
			lat: extra.lat.slice(from),
			lon: extra.lon.slice(from),
			heading: extra.heading.slice(from),
		})
		tracks.set(extra.assetId, {
			assetId: current.assetId,
			t: current.t.concat(tail.t),
			lat: current.lat.concat(tail.lat),
			lon: current.lon.concat(tail.lon),
			heading: current.heading.concat(tail.heading),
			coordinates: current.coordinates.concat(tail.coordinates),
		})
	}
	return {
		tracks: Array.from(tracks.values()),
		assignments: delta.assignments,
		truncated: base.truncated || delta.truncated,
	}
}

// Index of the last sample ≤ at, or -1 when every sample is after it.
export function lastIndexAtOrBefore(times: ReadonlyArray<number>, at: number): number {
	let low = 0
	let high = times.length - 1
	let found = -1
	while (low <= high) {
		const mid = (low + high) >>> 1
		if ((times[mid] as number) <= at) {
			found = mid
			low = mid + 1
		} else {
			high = mid - 1
		}
	}
	return found
}

export function positionAt(
	track: ReplayTrack,
	at: number,
): ReplayMapState['positions'][number] | null {
	const index = lastIndexAtOrBefore(track.t, at)
	if (index === -1) return null
	return {
		assetId: track.assetId,
		lat: track.lat[index] as number,
		lon: track.lon[index] as number,
		heading: track.heading[index] ?? null,
		at: track.t[index] as number,
	}
}

// The line up to the sample shown at T: it ends exactly on the marker.
export function trailUntil(track: ReplayTrack, at: number): LonLat[] {
	return track.coordinates.slice(0, lastIndexAtOrBefore(track.t, at) + 1)
}

// Crew active at T: `startedAt ≤ T AND (endedAt IS NULL OR endedAt > T)`.
export function crewAt(assignments: ReadonlyArray<ReplayAssignment>, at: number) {
	return assignments
		.filter((a) => a.startedAt <= at && (a.endedAt === null || a.endedAt > at))
		.map((a) => ({ assetId: a.assetId, userId: a.userId, userName: a.userName }))
}

export function replayStateAt(data: ReplayData, at: number): ReplayMapState {
	const positions: ReplayMapState['positions'] = []
	const trails: ReplayMapState['trails'] = []
	for (const track of data.tracks) {
		const position = positionAt(track, at)
		if (!position) continue
		positions.push(position)
		trails.push({ assetId: track.assetId, coordinates: trailUntil(track, at) })
	}
	return { positions, crew: crewAt(data.assignments, at), trails, tracks: data.tracks }
}
