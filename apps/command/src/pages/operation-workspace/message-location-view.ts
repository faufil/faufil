import {
	type MessageLocation,
	type MessageMention,
	decimalCoordinates,
	isMessageLocationLabel,
	mentionsFitText,
} from '@faufil/domain'

// (§18): how the App Coordination reads the place a Message carries and
// the Moyens it mentions. Pure, no React.

// Where « Voir sur la carte » goes: the coordinates frozen in the message, with a marker
// when nothing on the map stands there now (a point, a position, a POI moved or deleted).
export interface LocationFocus {
	lat: number
	lon: number
	marker: boolean
}

export interface MessageLocationState {
	// Always decimal, as the stored label writes them. `null` without coordinates (Pause).
	coordinates: string | null
	poiChange: 'moved' | 'deleted' | null
	// `null` when there is nothing to show: the card then does not open.
	focus: LocationFocus | null
}

type PoiNow = { id: string; lat: number | null; lon: number | null }

// Under a metre: a POI saved again at the same spot has not moved.
const SAME_SPOT_DEGREES = 1e-6

function poiChange(location: MessageLocation, pois: readonly PoiNow[] | undefined) {
	if (location.kind !== 'poi' || !pois) return null
	const poi = pois.find((candidate) => candidate.id === location.id)
	if (!poi) return 'deleted'
	if (poi.lat === null || poi.lon === null || location.lat === null || location.lon === null) {
		return null
	}
	const moved =
		Math.abs(poi.lat - location.lat) > SAME_SPOT_DEGREES ||
		Math.abs(poi.lon - location.lon) > SAME_SPOT_DEGREES
	return moved ? 'moved' : null
}

// `pois` is the Operation's current list, `undefined` while it loads (no change claimed then).
export function messageLocationState(
	location: MessageLocation,
	{ pois }: { pois: readonly PoiNow[] | undefined },
): MessageLocationState {
	const change = poiChange(location, pois)
	const { lat, lon } = location
	if (lat === null || lon === null) return { coordinates: null, poiChange: change, focus: null }
	// A POI in place or a Moyen has its own marker; a point, `self` or a moved/deleted POI gets one.
	const marker = location.kind === 'point' || location.kind === 'self' || change !== null
	return {
		coordinates: decimalCoordinates(lat, lon),
		poiChange: change,
		focus: { lat, lon, marker },
	}
}

export type MentionSegment = { text: string; assetId?: string }

// The text cut around its mentions, in order. Mentions that no longer fit the text (an
// older edit, a bad row) are dropped rather than cutting a word in half.
export function mentionSegments(
	text: string,
	mentions: readonly MessageMention[],
): MentionSegment[] {
	if (mentions.length === 0 || !mentionsFitText(text, mentions)) return [{ text }]
	const segments: MentionSegment[] = []
	let cursor = 0
	for (const mention of [...mentions].sort((a, b) => a.start - b.start)) {
		if (mention.start > cursor) segments.push({ text: text.slice(cursor, mention.start) })
		const end = mention.start + mention.length
		segments.push({ text: text.slice(mention.start, end), assetId: mention.assetId })
		cursor = end
	}
	if (cursor < text.length) segments.push({ text: text.slice(cursor) })
	return segments
}

// The place's name standing for a Message whose text is only the place's label (the thread
// list, a quote, the map bubble). `null` when the message says something of its own.
export type LocationPreviewSource = { text: string; location?: MessageLocation | null }

export function locationOnlyPreview(
	message: LocationPreviewSource,
	selfLabel: string,
): string | null {
	const { location } = message
	if (!location || !isMessageLocationLabel(message.text, location)) return null
	if (location.kind === 'self') return selfLabel
	if (location.kind === 'point') return message.text
	return location.name ?? message.text
}

// The place named after a text of its own (the map bubble): « Ma position » for `self`, the
// decimal coordinates for a point, the name otherwise. A point and `self` carry no name.
export function locationShortName(location: MessageLocation, selfLabel: string): string {
	if (location.kind === 'self') return selfLabel
	if (location.kind === 'point') {
		return location.lat === null || location.lon === null
			? ''
			: decimalCoordinates(location.lat, location.lon)
	}
	return location.name ?? ''
}
