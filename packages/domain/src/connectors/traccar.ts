import { z } from 'zod'

import type { ConnectorTypeDefinition } from './definition'
import { type ConnectorReading, type ReadingsTranslator, readCommonReading } from './readings'

// Traccar reads the protocols of commercial GPS boxes and forwards each position as JSON
// (`forward.type` = `json`): one `{ position, device }` object per call. Shape read in
// `PositionForwarderJson` and checked against a real Traccar 6.18.1.
const KNOTS_TO_METERS_PER_SECOND = 0.514444

const traccarBodyShape = z.object({
	position: z.record(z.string(), z.unknown()),
	device: z.record(z.string(), z.unknown()),
})

const traccarPositionSchema = z.object({
	latitude: z.number(),
	longitude: z.number(),
	fixTime: z.string(),
	// Traccar repeats an old position with one of these: it is not a new reading.
	valid: z.boolean().optional(),
	outdated: z.boolean().optional(),
	speed: z.number().nullish(),
	course: z.number().nullish(),
	accuracy: z.number().nullish(),
	attributes: z.record(z.string(), z.unknown()).nullish(),
})

// Only these two fields of `device` are read: it also carries a phone number and a contact,
// which are neither kept nor logged.
const traccarDeviceSchema = z.object({
	uniqueId: z.string(),
	name: z.string().nullish(),
})

// `batteryLevel` is a percentage; `battery` is a voltage and is ignored. A value out of
// range drops the battery, not the position.
function batteryLevel(attributes: Record<string, unknown> | null | undefined): number | undefined {
	const level = attributes?.batteryLevel
	if (typeof level !== 'number' || !Number.isFinite(level)) return undefined
	const rounded = Math.round(level)
	return rounded >= 0 && rounded <= 100 ? rounded : undefined
}

function readTraccarReading(body: z.infer<typeof traccarBodyShape>): ConnectorReading | null {
	const position = traccarPositionSchema.safeParse(body.position)
	const device = traccarDeviceSchema.safeParse(body.device)
	if (!position.success || !device.success) return null
	const fix = position.data
	if (fix.valid === false || fix.outdated === true) return null
	return readCommonReading({
		deviceId: device.data.uniqueId,
		deviceName: device.data.name?.trim() || undefined,
		lat: fix.latitude,
		lon: fix.longitude,
		capturedAt: fix.fixTime,
		// 0 means the box gave no precision.
		accuracy: fix.accuracy ? fix.accuracy : undefined,
		heading: fix.course ?? undefined,
		speed: fix.speed == null ? undefined : fix.speed * KNOTS_TO_METERS_PER_SECOND,
		batteryLevel: batteryLevel(fix.attributes),
	})
}

export const readTraccarReadings: ReadingsTranslator = (body) => {
	const shape = traccarBodyShape.safeParse(body)
	return shape.success ? [readTraccarReading(shape.data)] : null
}

// For an Organization that runs its own Traccar server.
export const traccarConnectorType = {
	type: 'traccar',
	name: 'Traccar',
	defaultReportIntervalSeconds: 300,
	capabilities: { battery: true, heading: true, speed: true },
	readReadings: readTraccarReadings,
} as const satisfies ConnectorTypeDefinition
