type Translate = (key: string, options?: Record<string, unknown>) => string

// A travel time in « Mesurer »: « 12 min », « 1 h 05 », as the mockup shows.
// Two units, unlike an ETA (`formatEta`): comparing who arrives first needs the minutes past
// the hour.
export function formatTravelDuration(t: Translate, seconds: number): string {
	const total = Math.max(1, Math.round(seconds / 60))
	if (total < 60) return t('common.duration.minutes', { count: total })
	const minutes = String(total % 60).padStart(2, '0')
	return t('common.duration.hoursMinutes', { hours: Math.floor(total / 60), minutes })
}
