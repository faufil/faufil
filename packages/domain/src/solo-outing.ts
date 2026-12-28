import { z } from 'zod'

// Et §4 — la Sortie en solo : le serveur tient l'échéance de Check-in, le
// silence déclenche l'Alerte. Les bornes servent à la fois aux défauts de l'Opération
// et aux valeurs modifiées au démarrage.
export const soloCheckInIntervalMinutesSchema = z.number().int().min(1).max(1440)
export const soloGraceMinutesSchema = z.number().int().min(0).max(240)
export const soloSignalLostMinutesSchema = z.number().int().min(5).max(1440)
// Durée prévue, comme l'absence de réseau annoncée : au plus 24 h.
export const soloDurationMinutesSchema = z.number().int().min(1).max(1440)
// Délai sans aucun mouvement avant « Tout va bien ? ».
export const soloNoMovementMinutesSchema = z.number().int().min(5).max(240)
export const phoneMotionSchema = z.enum(['still', 'moving'])
export type PhoneMotion = z.infer<typeof phoneMotionSchema>

// Remonte l'écart minimal entre le seuil de batterie faible et la recharge qui réarme
// l'Alerte (« le seuil plus 5 points »).
export const BATTERY_RECHARGE_MARGIN_POINTS = 5

export const soloOutingSchema = z.object({
	id: z.string().uuid(),
	operationId: z.string().uuid(),
	assetId: z.string().uuid(),
	// L'équipier ; null une fois son compte supprimé.
	userId: z.string().nullable(),
	startedAt: z.date(),
	startedBy: z.string().nullable(),
	plannedEndAt: z.date(),
	checkInIntervalMinutes: z.number().int(),
	graceMinutes: z.number().int(),
	signalLostMinutes: z.number().int(),
	nextCheckInDueAt: z.date(),
	noNetworkUntil: z.date().nullable(),
	lastCheckInAt: z.date().nullable(),
	// Null : la Sortie n'est pas surveillée pour l'immobilité.
	noMovementMinutes: z.number().int().nullable(),
	stillSince: z.date().nullable(),
	lastMotionSignalAt: z.date().nullable(),
	endedAt: z.date().nullable(),
	endedBy: z.string().nullable(),
})
export type SoloOuting = z.infer<typeof soloOutingSchema>
