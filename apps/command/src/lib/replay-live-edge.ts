// A release this close to `now` counts as « back to live ». Callers pass the real
// clock, not the hook's `nowMs`: `useReplayStartAt` commits in the render that shows the
// Rejeu tab, whose `nowMs` is still the one from when the tab was hidden.
const LIVE_EDGE_MS = 1500

export function isAtLiveEdge(time: number, now: number): boolean {
	return time >= now - LIVE_EDGE_MS
}
