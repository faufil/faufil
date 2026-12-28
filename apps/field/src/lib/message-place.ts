import {
	type MessageLocation,
	type MessageLocationInput,
	type MessageMention,
	decimalCoordinates,
	haversineDistanceMeters,
	isMessageLocationLabel,
} from '@faufil/domain'

import { resolveQuoteWithFiles } from './message-attachment-display'

// What a Message's place card and mentions show on App Terrain, from
// what the phone already holds (no request: it must work without network).

export interface LatLon {
	lat: number
	lon: number
}

export interface KnownPoi extends LatLon {
	id: string
	poiTypeId: string | null
}

// What the map does when the card is touched: centre, open a known POI's own sheet, draw
// the message's point when the POI is not (or no longer) there, or the message's own sheet.
export interface MapPlaceRequest {
	located: LatLon & { id: string }
	poiId: string | null
	marker: LatLon | null
	sheet: { title: string; icon: string | null; kind: MessageLocation['kind'] } | null
}

export type PlaceDetail =
	| { type: 'distance'; meters: number }
	| { type: 'coordinates'; text: string }
	| { type: 'authorAt'; at: Date }
	| { type: 'paused' }
	| { type: 'noPosition' }

export interface MessagePlaceView {
	kind: MessageLocation['kind']
	title: string | null // null: « Ma position » without coordinates, the app's own words
	icon: string | null
	poiTypeId: string | null
	detail: PlaceDetail | null
	request: MapPlaceRequest | null // null: nothing to open (Pause, no position)
}

// Below this, a POI has not moved since the message (a stored float, not a new place).
const SAME_PLACE_DEGREES = 1e-6

function coordinatesOf(location: MessageLocation): LatLon | null {
	return location.lat !== null && location.lon !== null
		? { lat: location.lat, lon: location.lon }
		: null
}

function distanceOrCoordinates(at: LatLon, reading: LatLon | null): PlaceDetail {
	return reading
		? { type: 'distance', meters: haversineDistanceMeters(reading, at) }
		: { type: 'coordinates', text: decimalCoordinates(at.lat, at.lon) }
}

function movedSince(poi: LatLon, at: LatLon): boolean {
	return (
		Math.abs(poi.lat - at.lat) > SAME_PLACE_DEGREES ||
		Math.abs(poi.lon - at.lon) > SAME_PLACE_DEGREES
	)
}

function placeDetail(location: MessageLocation, at: LatLon, reading: LatLon | null) {
	if (location.kind === 'self') {
		return location.positionAt
			? { type: 'authorAt' as const, at: new Date(location.positionAt) }
			: null
	}
	if (location.kind === 'point' && !reading) return null // the title already gives them
	return distanceOrCoordinates(at, reading)
}

export function resolveMessagePlace(
	location: MessageLocation,
	messageId: string,
	reading: LatLon | null,
	pois: ReadonlyMap<string, KnownPoi>,
): MessagePlaceView {
	const at = coordinatesOf(location)
	const known = location.kind === 'poi' && location.id ? pois.get(location.id) : undefined
	const base = { kind: location.kind, icon: location.icon, poiTypeId: known?.poiTypeId ?? null }
	if (!at) {
		const detail: PlaceDetail = { type: location.kind === 'self' ? 'paused' : 'noPosition' }
		return { ...base, title: location.name, detail, request: null }
	}
	const coordinates = decimalCoordinates(at.lat, at.lon)
	const title = location.kind === 'point' || location.kind === 'self' ? coordinates : location.name
	const detail = placeDetail(location, at, reading)
	if (known) {
		const located = { id: known.id, lat: known.lat, lon: known.lon }
		const marker = movedSince(known, at) ? at : null
		return { ...base, title, detail, request: { located, poiId: known.id, marker, sheet: null } }
	}
	const sheet = { title: title ?? coordinates, icon: location.icon, kind: location.kind }
	const located = { id: `message-place:${messageId}`, ...at }
	return { ...base, title, detail, request: { located, poiId: null, marker: at, sheet } }
}

// A message still in the outbox carries what its author chose, not yet the server's copy.
export function messageLocationFromInput(input: MessageLocationInput): MessageLocation {
	const withId = input.kind === 'poi' || input.kind === 'asset'
	return {
		kind: input.kind,
		id: withId ? input.id : null,
		name: withId ? input.name : null,
		icon: withId ? (input.icon ?? null) : null,
		lat: input.lat ?? null,
		lon: input.lon ?? null,
		positionAt: 'positionAt' in input ? (input.positionAt ?? null) : null,
	}
}

export function queuedPlaceFields(entry: {
	location?: MessageLocationInput
	mentions?: MessageMention[]
}) {
	return {
		location: entry.location ? messageLocationFromInput(entry.location) : null,
		mentions: entry.mentions,
	}
}

type QuoteArgs = Parameters<typeof resolveQuoteWithFiles>
type QuoteContext = Omit<QuoteArgs[1], 'channelMessages'> & {
	channelMessages: ReadonlyArray<QuoteArgs[0] & { location?: MessageLocation | null }>
}

// 's quote; a quoted message that only carries a place reads the place's name.
export function resolveQuoteWithPlace(message: QuoteArgs[0], context: QuoteContext) {
	const quote = resolveQuoteWithFiles(message, context)
	const quoted = context.channelMessages.find((other) => other.id === message.replyToMessageId)
	const name = quoted?.location?.name
	if (!quote || !name || !isMessageLocationLabel(quoted.text, quoted.location)) return quote
	return { ...quote, text: name }
}

export interface BodySegment {
	text: string
	assetId: string | null
}

// The text cut at its mentions. A mention outside the text or over another
// is left as plain text rather than trusted.
export function splitMentions(text: string, mentions: readonly MessageMention[] = []) {
	const segments: BodySegment[] = []
	let end = 0
	for (const mention of [...mentions].sort((a, b) => a.start - b.start)) {
		const stop = mention.start + mention.length
		if (mention.start < end || stop > text.length) continue
		if (mention.start > end) segments.push({ text: text.slice(end, mention.start), assetId: null })
		segments.push({ text: text.slice(mention.start, stop), assetId: mention.assetId })
		end = stop
	}
	if (end < text.length) segments.push({ text: text.slice(end), assetId: null })
	return segments
}
