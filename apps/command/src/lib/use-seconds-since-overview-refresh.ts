import { useEffect, useState } from 'react'

// No encart exists yet (each lands via its own ticket), so
// there is no real query to time. This ticks a local "refreshed" mark every
// 30s (the Vue d'ensemble's target cadence) so the header text is truthful
// today, and is the seam the encarts replace with their queries' own
// `dataUpdatedAt` once they exist.
export function useSecondsSinceOverviewRefresh(): number {
	const [lastRefreshedAt, setLastRefreshedAt] = useState(() => Date.now())
	const [now, setNow] = useState(() => Date.now())

	useEffect(() => {
		const refreshTimer = setInterval(() => setLastRefreshedAt(Date.now()), 30_000)
		const tickTimer = setInterval(() => setNow(Date.now()), 1_000)
		return () => {
			clearInterval(refreshTimer)
			clearInterval(tickTimer)
		}
	}, [])

	return Math.max(0, Math.floor((now - lastRefreshedAt) / 1000))
}
