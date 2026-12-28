import { and, db, eq, isNull, soloOutingCheckIns, soloOutings } from '@faufil/db'
import {
	generateId,
	isPcRole,
	phoneMotionSchema,
	soloCheckInIntervalMinutesSchema,
	soloDurationMinutesSchema,
	soloGraceMinutesSchema,
	soloNoMovementMinutesSchema,
	soloOutingSchema,
	soloSignalLostMinutesSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { displayName } from '../alert-journal'
import { requireOperationMembership } from '../authorization'
import { formatJournalTime } from '../journal-time'
import { requireOuting, requireOwnOuting } from '../solo-outing-access'
import { activeOutingAlerts, closeAlertsByServer } from '../solo-outing-alerts'
import { assetLabel, closeEndedOutingAlerts, logOutingEvent } from '../solo-outing-end'
import { extendSoloOuting } from '../solo-outing-extend'
import { applyMotionSignal, resolveNoMovementMinutes } from '../solo-outing-motion'
import { requireSoloOutingOperation, resolveOutingTarget } from '../solo-outing-start'
import { protectedProcedure, router } from '../trpc'
import { listActiveSoloOutings } from './solo-outing-list'

// Et §4 — the Sortie en solo: the server holds the Check-in deadline,
// and the silence at the deadline raises the Alerte (evaluated by solo-outing-watch.ts).
// Server-written Journal descriptions are hardcoded French, same precedent as alert.ts.

const MINUTE_MS = 60_000

// Thrown inside the Check-in transaction to roll it back when the Sortie just ended.
class CheckInEndedError extends Error {}

export const soloOutingRouter = router({
	// The crew member for their own Moyen, or an Admin/Éditeur for a Moyen (`assetId`),
	// when the Operation allows it. The planned duration is mandatory; the Check-in
	// interval, grace and signal-loss delays default to the Operation's and can be
	// changed here. Idempotent: starting again on the same Moyen returns the active Sortie.
	start: protectedProcedure
		.input(
			z.object({
				operationId: z.string().uuid(),
				assetId: z.string().uuid().optional(),
				plannedDurationMinutes: soloDurationMinutesSchema,
				checkInIntervalMinutes: soloCheckInIntervalMinutesSchema.optional(),
				graceMinutes: soloGraceMinutesSchema.optional(),
				signalLostMinutes: soloSignalLostMinutesSchema.optional(),
				// Null: not watched for immobility. Omitted: the Operation's setting.
				noMovementMinutes: soloNoMovementMinutesSchema.nullable().optional(),
			}),
		)
		.output(soloOutingSchema)
		.mutation(async ({ ctx, input }) => {
			const callerId = ctx.session.user.id
			const { role } = await requireOperationMembership(ctx.session, input.operationId)
			if (role === 'OBSERVER') throw new TRPCError({ code: 'FORBIDDEN' })
			const operation = await requireSoloOutingOperation(input.operationId)
			const noMovementMinutes = resolveNoMovementMinutes(operation, input.noMovementMinutes)
			const { assetId, userId } = await resolveOutingTarget(
				callerId,
				input.operationId,
				input.assetId,
				isPcRole(role),
			)

			const [existing] = await db
				.select()
				.from(soloOutings)
				.where(and(eq(soloOutings.userId, userId), isNull(soloOutings.endedAt)))
			if (existing) {
				if (existing.assetId === assetId && existing.operationId === input.operationId) {
					return existing
				}
				throw new TRPCError({ code: 'CONFLICT', message: 'A Solo outing is already active' })
			}

			const now = new Date()
			const interval = input.checkInIntervalMinutes ?? operation.interval
			const plannedEndAt = new Date(now.getTime() + input.plannedDurationMinutes * MINUTE_MS)
			const firstDue = new Date(now.getTime() + interval * MINUTE_MS)
			const [created] = await db
				.insert(soloOutings)
				.values({
					id: generateId(),
					operationId: input.operationId,
					assetId,
					userId,
					startedAt: now,
					startedBy: callerId,
					plannedEndAt,
					checkInIntervalMinutes: interval,
					graceMinutes: input.graceMinutes ?? operation.grace,
					signalLostMinutes: input.signalLostMinutes ?? operation.signalLost,
					noMovementMinutes,
					// The planned end is a Check-in deadline like the others.
					nextCheckInDueAt: firstDue < plannedEndAt ? firstDue : plannedEndAt,
				})
				.onConflictDoNothing()
				.returning()
			// Lost a race against a simultaneous start on the same person or Moyen.
			if (!created)
				throw new TRPCError({ code: 'CONFLICT', message: 'A Solo outing is already active' })

			await logOutingEvent(
				created,
				callerId,
				'SOLO_OUTING_STARTED',
				`Sortie en solo de ${await displayName(userId)} (${await assetLabel(assetId)}) : fin prévue ${formatJournalTime(plannedEndAt, now)}, Check-in toutes les ${created.checkInIntervalMinutes} min.`,
			)
			return created
		}),

	// « Tout va bien. » Idempotent per client identifier: a Check-in made offline arrives
	// late through the outbox and a client that missed the answer sends it again; neither
	// counts twice. News: closes the open missed-Check-in, lost-signal and no-movement Alertes.
	checkIn: protectedProcedure
		.input(
			z.object({
				id: z.string().uuid(),
				clientId: z.string().min(1).max(100),
				// When the crew member answered, on the phone's clock (informative).
				capturedAt: z.coerce.date().optional(),
			}),
		)
		.output(soloOutingSchema)
		.mutation(async ({ ctx, input }) => {
			const userId = ctx.session.user.id
			const outing = await requireOwnOuting(input.id, userId)
			if (outing.endedAt) return outing

			const now = new Date()
			const next = new Date(now.getTime() + outing.checkInIntervalMinutes * MINUTE_MS)
			// Before the planned end, that end caps the next deadline; past it the person is
			// late but answering, so the usual interval applies.
			const nextCheckInDueAt =
				now < outing.plannedEndAt && outing.plannedEndAt < next ? outing.plannedEndAt : next
			// One transaction: a recorded client id with a deadline that never moved would
			// turn the client's replay into a lost Check-in.
			const row = await db
				.transaction(async (tx) => {
					const [recorded] = await tx
						.insert(soloOutingCheckIns)
						.values({
							soloOutingId: outing.id,
							clientId: input.clientId,
							capturedAt: input.capturedAt ?? now,
						})
						.onConflictDoNothing()
						.returning({ clientId: soloOutingCheckIns.clientId })
					// A replay: already counted.
					if (!recorded) return null
					// A Check-in proves the phone is online again, so it also ends an announced
					// absence of network (a longer one can be announced again).
					const [updated] = await tx
						.update(soloOutings)
						.set({ lastCheckInAt: now, nextCheckInDueAt, noNetworkUntil: null })
						.where(and(eq(soloOutings.id, outing.id), isNull(soloOutings.endedAt)))
						.returning()
					// Ended between the read and the write: roll the record back too.
					if (!updated) throw new CheckInEndedError()
					return updated
				})
				.catch((error) => {
					if (error instanceof CheckInEndedError) return 'ended' as const
					throw error
				})
			if (row === null) return outing
			if (row === 'ended') return requireOuting(outing.id)

			await closeAlertsByServer(
				await activeOutingAlerts(row.id, ['check_in_missed', 'signal_lost', 'no_movement']),
				'news_received',
				now,
			)
			await logOutingEvent(
				row,
				userId,
				'CHECK_IN_RECEIVED',
				`Check-in de ${await displayName(userId)} (${await assetLabel(row.assetId)}).`,
			)
			return row
		}),

	// The phone stopped or started moving again. The crew member's own
	// Sortie only. Replays and signals older than the last one handled change nothing; the
	// once-a-minute evaluation opens the `no_movement` Alerte. A movement never closes it.
	reportMotion: protectedProcedure
		.input(
			z.object({
				id: z.string().uuid(),
				clientId: z.string().min(1).max(100),
				state: phoneMotionSchema,
				// Seconds since the phone saw the change, not a time: its clock is not trusted.
				ageSeconds: z.number().int().min(0).max(86_400),
			}),
		)
		.output(soloOutingSchema)
		.mutation(async ({ ctx, input }) => {
			const outing = await requireOwnOuting(input.id, ctx.session.user.id)
			const { id: _id, ...signal } = input
			const updated = await applyMotionSignal(outing, signal, new Date())
			return updated ?? requireOuting(outing.id)
		}),

	// « Pas de réseau pendant N minutes » : the Check-in deadline and the signal-loss
	// evaluation do not fall before the end of the announced absence.
	announceNoNetwork: protectedProcedure
		.input(z.object({ id: z.string().uuid(), durationMinutes: soloDurationMinutesSchema }))
		.output(soloOutingSchema)
		.mutation(async ({ ctx, input }) => {
			const userId = ctx.session.user.id
			const outing = await requireOwnOuting(input.id, userId)
			if (outing.endedAt)
				throw new TRPCError({ code: 'CONFLICT', message: 'Solo outing has ended' })

			const noNetworkUntil = new Date(Date.now() + input.durationMinutes * MINUTE_MS)
			const [row] = await db
				.update(soloOutings)
				.set({ noNetworkUntil })
				.where(and(eq(soloOutings.id, outing.id), isNull(soloOutings.endedAt)))
				.returning()
			if (!row) throw new TRPCError({ code: 'CONFLICT', message: 'Solo outing has ended' })

			await logOutingEvent(
				row,
				userId,
				'NO_NETWORK_ANNOUNCED',
				`${await displayName(userId)} (${await assetLabel(row.assetId)}) annonce une absence de réseau de ${input.durationMinutes} min.`,
			)
			return row
		}),

	// « Prolonger » : the crew member, or an Admin/Éditeur.
	extend: extendSoloOuting,

	// « Sortie terminée » — the crew member, or an Admin/Éditeur. Closes the Sortie's open
	// Alertes (`closeReason = outing_ended`). Idempotent on an already ended Sortie.
	end: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(soloOutingSchema)
		.mutation(async ({ ctx, input }) => {
			const callerId = ctx.session.user.id
			const outing = await requireOuting(input.id)
			const { role } = await requireOperationMembership(ctx.session, outing.operationId)
			if (outing.userId !== callerId && !isPcRole(role)) throw new TRPCError({ code: 'FORBIDDEN' })
			if (outing.endedAt) return outing

			const now = new Date()
			const [row] = await db
				.update(soloOutings)
				.set({ endedAt: now, endedBy: callerId })
				.where(and(eq(soloOutings.id, outing.id), isNull(soloOutings.endedAt)))
				.returning()
			if (!row) return requireOuting(outing.id)

			await closeEndedOutingAlerts(row, now)
			await logOutingEvent(
				row,
				callerId,
				'SOLO_OUTING_ENDED',
				`Sortie en solo de ${await displayName(row.userId)} (${await assetLabel(row.assetId)}) terminée.`,
			)
			return row
		}),

	// Admin, Éditeur and Responsable d'alerte, with the names (solo-outing-list.ts).
	listActive: listActiveSoloOutings,
})
