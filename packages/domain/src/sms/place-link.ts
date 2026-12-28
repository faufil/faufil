// The `/p#` link of a place sent by the Coordination in an SMS, so the App
// Terrain can open it without internet. Payload: Operation short id (4) · kind (1: POI,
// 2: asset position) · short id (4) · minutes (3) · position (7) · name length (1) + UTF-8.
import type { GeoPoint } from '../geo'
import { concatBytes } from './bytes'
import {
	decodeSmsLatLon,
	decodeSmsText,
	decodeSmsTime,
	encodeSmsLatLon,
	encodeSmsText,
	encodeSmsTime,
} from './link-fields'
import {
	type SmsLinkError,
	decodeSmsLink,
	encodeSmsLink,
	isFrameEnd,
	smsShortId,
} from './link-frame'

export type SmsPlaceKind = 'poi' | 'asset'
const KIND_CODES: Record<SmsPlaceKind, number> = { poi: 1, asset: 2 }
const KIND_OF_CODE = new Map(
	Object.entries(KIND_CODES).map(([kind, code]) => [code, kind as SmsPlaceKind]),
)

// Offsets inside the payload, as in the layout above.
const KIND_OFFSET = 4
const ID_OFFSET = 5
const TIME_OFFSET = 9
const POSITION_OFFSET = 12
const NAME_OFFSET = 19

export interface SmsPlaceInput extends GeoPoint {
	kind: SmsPlaceKind
	id: string
	/** A short name: the whole link must still fit in the SMS. */
	name: string
	at: Date
}

export interface SmsPlace extends GeoPoint {
	kind: SmsPlaceKind
	operationShortId: Uint8Array
	shortId: Uint8Array
	name: string
	at: Date
}

export function buildSmsPlaceLink(
	operationId: string,
	place: SmsPlaceInput,
	origin?: string,
): string {
	const payload = concatBytes(
		smsShortId(operationId),
		Uint8Array.of(KIND_CODES[place.kind]),
		smsShortId(place.id),
		encodeSmsTime(place.at),
		encodeSmsLatLon(place),
		encodeSmsText(place.name),
	)
	return encodeSmsLink('p', payload, origin)
}

export type ParsedSmsPlaceLink = { ok: true; place: SmsPlace } | { ok: false; reason: SmsLinkError }

export function parseSmsPlaceLink(link: string): ParsedSmsPlaceLink {
	const frame = decodeSmsLink(link)
	if (!frame.ok) return frame
	const payload = frame.payload
	const kind = KIND_OF_CODE.get(payload[KIND_OFFSET] ?? 0)
	const latLon = payload.length >= NAME_OFFSET ? decodeSmsLatLon(payload, POSITION_OFFSET) : null
	const name = latLon ? decodeSmsText(payload, NAME_OFFSET) : null
	if (frame.kind !== 'p' || !kind || !latLon || !name || !isFrameEnd(payload, name.end)) {
		return { ok: false, reason: 'corrupt' }
	}
	return {
		ok: true,
		place: {
			kind,
			operationShortId: payload.slice(0, KIND_OFFSET),
			shortId: payload.slice(ID_OFFSET, TIME_OFFSET),
			at: decodeSmsTime(payload, TIME_OFFSET),
			...latLon,
			name: name.text,
		},
	}
}
