// At live, the replay session's history trails the live edge by at most this
// much: past it, one delta load [bound, now] catches up, so the activity strip and its
// count keep following Moyens that move after the tab was opened. One small request
// every few seconds while the Rejeu tab sits at live.
export const LIVE_FOLLOW_LAG_MS = 5000

// The instant the session's history must reach (`useReplayTrack` loads a delta once it
// passes the loaded bound).
// - tab not shown: nothing to load
// - at live: `now` less the allowed lag
// - replaying: the replayed instant, the lower of the frame's and the state's (on
//   leaving live, the frame lags one frame on the live instant, past the bound)
export function replayTrackTarget(params: {
	isActive: boolean
	isLive: boolean
	frameTime: number
	selectedTime: number
	now: number
}): number {
	if (!params.isActive) return Number.NEGATIVE_INFINITY
	if (params.isLive) return params.now - LIVE_FOLLOW_LAG_MS
	return Math.min(params.frameTime, params.selectedTime)
}
