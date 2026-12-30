import { formatDistanceMeters } from '@faufil/domain'

type Translate = (key: string, options?: Record<string, unknown>) => string

// « à 900 m », how far a place is from the phone's own reading.
export function distanceAway(t: Translate, meters: number, language: string): string {
	return t('field.messages.place.distance', { distance: formatDistanceMeters(meters, language) })
}
