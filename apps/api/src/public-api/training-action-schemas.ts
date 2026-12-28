// What a Personnage can do, a closed list. Each gesture is the one a crew
// member makes in the App Terrain, with the same limits.
import { z } from 'zod/v4'

const id = z.guid()
const instant = z.iso.datetime({ offset: true })

const reading = z.object({
	lat: z.number().min(-90).max(90),
	lon: z.number().min(-180).max(180),
	accuracy: z.number().min(0.01).max(50_000).meta({ description: 'In meters.' }),
	heading: z.number().min(0).max(360).optional(),
	speed: z.number().min(0).max(150).optional().meta({ description: 'In meters per second.' }),
	batteryLevel: z.number().int().min(0).max(100).optional(),
	capturedAt: instant.meta({ description: 'When the position was taken; may be in the past.' }),
})

const action = z.discriminatedUnion('type', [
	z.object({ type: z.literal('positions'), readings: z.array(reading).min(1).max(100) }),
	z.object({
		type: z.literal('message'),
		text: z.string().trim().min(1).max(10_000),
		to: z.enum(['operation', 'team', 'asset']).meta({
			description: 'The whole Operation, a Team or an asset.',
		}),
		teamId: id.optional(),
		assetId: id.optional(),
		urgent: z.boolean().optional(),
	}),
	z.object({ type: z.literal('raiseSos') }),
	z.object({ type: z.literal('liftSos'), alertId: id }),
	z.object({ type: z.literal('setStatus'), statusId: id }),
	z.object({ type: z.literal('acceptDispatch'), dispatchId: id }),
	z.object({ type: z.literal('arrive'), dispatchId: id }),
	z.object({
		type: z.literal('startSoloOuting'),
		plannedDurationMinutes: z.number().int().min(1).max(1440),
		checkInIntervalMinutes: z.number().int().min(1).max(1440).optional(),
	}),
	z.object({ type: z.literal('checkIn'), soloOutingId: id }),
	z.object({ type: z.literal('endSoloOuting'), soloOutingId: id }),
])
export type TrainingAction = z.infer<typeof action>

export const trainingActionBodySchema = z.object({
	id,
	characterId: z.string().min(1).max(100),
	action,
})

export const trainingActionResultSchema = z.object({
	id: z.string().nullable().meta({
		description: 'The message, alert or solo outing created; null for the other gestures.',
	}),
})

export const trainingOperationPathSchema = z.object({ id })
export const trainingOperationClosedSchema = z.object({ status: z.literal('CLOSED') })
export const trainingOperationDeletedSchema = z.object({ deleted: z.literal(true) })
