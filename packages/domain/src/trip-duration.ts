// A trip's time with two units, « 1 h 39 », « 6 h 45 »: a Tournée of several hours
// read « 6 h » with `estimatedDuration`, most of an hour off. Rounded to the minute like an
// estimate; a whole number of hours stays « 6 h ». No days: a trip is counted in hours.
export type TripDurationDisplay =
	| { unit: 'lessThanMinute' }
	| { unit: 'minutes'; minutes: number }
	| { unit: 'hours'; hours: number }
	| { unit: 'hoursMinutes'; hours: number; minutes: number }

export function tripDuration(seconds: number): TripDurationDisplay {
	const totalMinutes = Math.round(Math.max(0, seconds) / 60)
	if (totalMinutes < 1) return { unit: 'lessThanMinute' }
	if (totalMinutes < 60) return { unit: 'minutes', minutes: totalMinutes }
	const hours = Math.floor(totalMinutes / 60)
	const minutes = totalMinutes % 60
	return minutes === 0 ? { unit: 'hours', hours } : { unit: 'hoursMinutes', hours, minutes }
}
