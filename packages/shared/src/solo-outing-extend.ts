// « Prolonger » : la fin prévue d'une Sortie en solo recule.
import { and, db, eq, isNull, soloOutings } from '@faufil/db'
import {
	type SoloOuting,
	isPcRole,
	soloDurationMinutesSchema,
	soloOutingSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { displayName } from './alert-journal'
import { requireOperationMembership } from './authorization'
import { formatJournalTime } from './journal-time'
import { requireOuting } from './solo-outing-access'
import { assetLabel, logOutingEvent } from './solo-outing-end'
import { protectedProcedure } from './trpc'

const MINUTE_MS = 60_000

type Schedule = Pick<
	SoloOuting,
	'startedAt' | 'lastCheckInAt' | 'checkInIntervalMinutes' | 'nextCheckInDueAt'
>

// The deadline after an extension, computed as at the start: the next normal Check-in, capped
// by the new end. An extension is not a Check-in, so a deadline already passed stays passed.
export function dueAfterExtension(outing: Schedule, plannedEndAt: Date): Date {
	const from = outing.lastCheckInAt ?? outing.startedAt
	const normal = new Date(from.getTime() + outing.checkInIntervalMinutes * MINUTE_MS)
	const next = normal < plannedEndAt ? normal : plannedEndAt
	// Never later than what the server already expects before the old end, never earlier.
	return next < outing.nextCheckInDueAt ? outing.nextCheckInDueAt : next
}

// The crew member, or an Admin/Éditeur. `fromPlannedEndAt` is the end the caller saw: the
// write applies only to that end, so a replay (the outbox resending after a lost answer)
// finds the end already moved and changes nothing.
export const extendSoloOuting = protectedProcedure
	.input(
		z.object({
			id: z.string().uuid(),
			fromPlannedEndAt: z.coerce.date(),
			durationMinutes: soloDurationMinutesSchema,
		}),
	)
	.output(soloOutingSchema)
	.mutation(async ({ ctx, input }) => {
		const callerId = ctx.session.user.id
		const outing = await requireOuting(input.id)
		const { role } = await requireOperationMembership(ctx.session, outing.operationId)
		if (outing.userId !== callerId && !isPcRole(role)) throw new TRPCError({ code: 'FORBIDDEN' })
		if (outing.endedAt) throw new TRPCError({ code: 'CONFLICT', message: 'Solo outing has ended' })

		const plannedEndAt = new Date(
			input.fromPlannedEndAt.getTime() + input.durationMinutes * MINUTE_MS,
		)
		if (outing.plannedEndAt.getTime() === plannedEndAt.getTime()) return outing
		if (outing.plannedEndAt.getTime() !== input.fromPlannedEndAt.getTime()) {
			throw new TRPCError({ code: 'CONFLICT', message: 'Planned end has changed' })
		}

		const [row] = await db
			.update(soloOutings)
			.set({ plannedEndAt, nextCheckInDueAt: dueAfterExtension(outing, plannedEndAt) })
			.where(
				and(
					eq(soloOutings.id, outing.id),
					eq(soloOutings.plannedEndAt, outing.plannedEndAt),
					isNull(soloOutings.endedAt),
				),
			)
			.returning()
		// Ended, or extended by someone else, between the read and the write.
		if (!row) {
			const current = await requireOuting(outing.id)
			if (current.plannedEndAt.getTime() === plannedEndAt.getTime()) return current
			throw new TRPCError({ code: 'CONFLICT', message: 'Solo outing has changed' })
		}

		await logOutingEvent(
			row,
			callerId,
			'SOLO_OUTING_EXTENDED',
			`Sortie en solo de ${await displayName(row.userId)} (${await assetLabel(row.assetId)}) prolongée de ${input.durationMinutes} min : fin prévue ${formatJournalTime(plannedEndAt, new Date())}.`,
		)
		return row
	})
