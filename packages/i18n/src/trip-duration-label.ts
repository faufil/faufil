import { tripDuration } from '@faufil/domain'

import { formatDuration } from './duration-label'

type Translate = (key: string, options?: Record<string, unknown>) => string

// A trip's time, « 23 min », « 1 h 39 », « 6 h », without the tilde.
export function formatTripDuration(t: Translate, seconds: number): string {
	const display = tripDuration(seconds)
	if (display.unit !== 'hoursMinutes') return formatDuration(t, display)
	const minutes = String(display.minutes).padStart(2, '0')
	return t('common.duration.hoursMinutes', { hours: display.hours, minutes })
}
