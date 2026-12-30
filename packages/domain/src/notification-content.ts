// What a phone needs to write a notification, asked of the server on
// receipt with the person's own session. The push itself stays categorical: no name, text or
// place goes through Google or Apple. Only what the text needs: never coordinates, a distance
// at most, computed by the server from the person's last position.
import { z } from 'zod'

import { alertCauseSchema } from './alert'
import { assetStatusCodeSchema } from './asset'
import { messageTargetTypeSchema } from './message'

// Straight-line metres from the person to the event, null when either position is unknown.
const distanceSchema = z.number().nonnegative().nullable()

const alertContentSchema = z.object({
	kind: z.literal('alert'),
	// The Journal event the push stood for, and the Alerte's state now (a closed one says so).
	event: z.enum(['raised', 'escalated', 'acknowledged', 'closed']),
	state: z.enum(['open', 'acknowledged', 'closed']),
	cause: alertCauseSchema,
	personName: z.string().nullable(),
	assetName: z.string(),
	distanceMeters: distanceSchema,
	// A missed Check-in: when it was due, ISO 8601 (the same type on the server and the phone).
	expectedAt: z.string().datetime().nullable(),
	// An escalation: minutes from the opening to the escalation.
	unhandledMinutes: z.number().int().nonnegative().nullable(),
})

// The fil a « Répondre » from the notification writes into, quoting the Message.
export const messageReplyTargetSchema = z.object({
	messageId: z.string(),
	targetType: messageTargetTypeSchema,
	targetOrganizationId: z.string().nullable(),
	targetTeamId: z.string().nullable(),
	targetAssetId: z.string().nullable(),
})
export type MessageReplyTarget = z.infer<typeof messageReplyTargetSchema>

const messageContentSchema = z.object({
	kind: z.literal('message'),
	authorName: z.string().nullable(),
	urgent: z.boolean(),
	text: z.string(),
	// Enough for « Photo » or « Document » when the Message has no text.
	attachments: z.array(z.object({ mimeType: z.string() })),
	// Null when the person may not write there. Absent from an older server: no « Répondre ».
	reply: messageReplyTargetSchema.nullable().optional(),
})

const destinationContentSchema = z.object({
	kind: z.literal('destination'),
	name: z.string().nullable(),
	distanceMeters: distanceSchema,
	// Recalled, or recalled since the push left.
	removed: z.boolean(),
})

const arrivalContentSchema = z.object({
	kind: z.literal('arrival'),
	name: z.string().nullable(),
	// Null outside a Tournée. `next` null: the Tournée is over.
	tour: z
		.object({ next: z.object({ name: z.string(), distanceMeters: distanceSchema }).nullable() })
		.nullable(),
})

const statusContentSchema = z.object({
	kind: z.literal('status'),
	// Null label: not customized, the phone translates the code.
	status: z.object({ label: z.string().nullable(), code: assetStatusCodeSchema.nullable() }),
	// Null: changed by the coordination; a name: a crewmate changed it.
	changedBy: z.string().nullable(),
})

// An assignment, a team move, a Tournée edit: what changed is the code, for whom the Moyen.
const assetContentSchema = z.object({
	kind: z.literal('asset'),
	assetName: z.string(),
})

export const notificationContentSchema = z.discriminatedUnion('kind', [
	alertContentSchema,
	messageContentSchema,
	destinationContentSchema,
	arrivalContentSchema,
	statusContentSchema,
	assetContentSchema,
])

export type NotificationContent = z.infer<typeof notificationContentSchema>
export type AlertNotificationContent = z.infer<typeof alertContentSchema>
