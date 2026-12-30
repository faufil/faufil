import { z } from 'zod'

import {
	accuracyMetersSchema,
	capturedAtSchema,
	headingDegreesSchema,
	latitudeSchema,
	longitudeSchema,
	speedMetersPerSecondSchema,
} from '../position'

// `POST /v1/readings`: what a Connector's type turns a received body into. The server
// then finds the Moyen from `deviceId`, never from the caller.
export interface ConnectorReading {
	deviceId: string
	deviceName: string | null
	lat: number
	lon: number
	// Null when the device gave none: the server puts its default.
	accuracy: number | null
	heading: number | null
	speed: number | null
	batteryLevel: number | null
	capturedAt: Date
}

// One entry per reading of the body, in its order. `null` is a reading that cannot be read.
export type TranslatedReadings = (ConnectorReading | null)[]

// A type's translation function: a pure function from the received body to readings.
// `null` means the body as a whole is unreadable (400).
export type ReadingsTranslator = (body: unknown) => TranslatedReadings | null

export const MAX_READINGS_PER_CALL = 200

// Without a precision, a reading counts as 30 m, as a Meshtastic fix does.
export const DEFAULT_READING_ACCURACY_METERS = 30

// What happened to each reading, in the order of the body.
export const READING_RESULTS = [
	'stored',
	'duplicate',
	'unknown_device',
	'not_linked',
	'paused',
	'operation_not_open',
	'operation_closed',
	'too_many',
	'invalid',
] as const
export type ReadingResult = (typeof READING_RESULTS)[number]

// The common format (`generic` type). `altitude` is accepted and not kept yet.
export const genericReadingSchema = z.object({
	deviceId: z.string().trim().min(1).max(200),
	deviceName: z.string().trim().min(1).max(200).optional(),
	lat: latitudeSchema,
	lon: longitudeSchema,
	capturedAt: z.string().datetime({ offset: true }),
	accuracy: accuracyMetersSchema.optional(),
	heading: headingDegreesSchema.optional(),
	speed: speedMetersPerSecondSchema.optional(),
	altitude: z.number().finite().gte(-1000).lte(100_000).optional(),
	batteryLevel: z.number().int().min(0).max(100).optional(),
})

// The body is checked as a whole first (an object with 1 to 200 `readings`), then each
// reading on its own, so a bad one does not refuse the others.
const genericBodyShape = z.object({
	readings: z.array(z.unknown()).min(1).max(MAX_READINGS_PER_CALL),
})

export function readCommonReading(raw: unknown): ConnectorReading | null {
	const parsed = genericReadingSchema.safeParse(raw)
	if (!parsed.success) return null
	const capturedAt = capturedAtSchema.safeParse(parsed.data.capturedAt)
	if (!capturedAt.success) return null
	const reading = parsed.data
	return {
		deviceId: reading.deviceId,
		deviceName: reading.deviceName ?? null,
		lat: reading.lat,
		lon: reading.lon,
		accuracy: reading.accuracy ?? null,
		heading: reading.heading ?? null,
		speed: reading.speed ?? null,
		batteryLevel: reading.batteryLevel ?? null,
		capturedAt: capturedAt.data,
	}
}

export const readGenericReadings: ReadingsTranslator = (body) => {
	const shape = genericBodyShape.safeParse(body)
	return shape.success ? shape.data.readings.map(readCommonReading) : null
}
