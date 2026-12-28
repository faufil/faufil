// « 3 h 01 » from 60 min on, « 12 min » below.
export function formatReplayAgo(ms: number): string {
	const minutes = Math.max(0, Math.round(ms / 60_000))
	if (minutes < 60) return `${minutes} min`
	return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`
}
