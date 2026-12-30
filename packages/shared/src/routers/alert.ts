import { alerts, and, assets, assignments, db, desc, eq, isNull, ne, sql } from '@faufil/db'
import {
	NO_ACTIVE_ASSIGNMENT_MESSAGE,
	alertSchema,
	dataOriginSchema,
	raiseSosInputSchema,
	smsSosAttemptKey,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { CAUSE_LABELS, assetName, displayName, logAlertEvent } from '../alert-journal'
import { lastKnownPosition } from '../alert-opening-position'
import { formatPosition } from '../alert-position-text'
import { requireOperationMembership } from '../authorization'
import { runInBackground } from '../background-task'
import { replyTakenInCharge } from '../meshcore/replies'
import { emitAlertChanged } from '../realtime-events'
import { withOrigins } from '../record-origin-read'
import { openSos, requireSosAvailable } from '../sos-opening'
import { protectedProcedure, router } from '../trpc'
import { alertFieldProcedures, canRespondToAlerts, requireAlert } from './alert-field'

// The Alerte's foundation and its first trigger, the SOS. One Alerte, four causes, one path; a SOS
// ends the Pause. Keep both rules when touching this file. Server-written Journal descriptions are
// hardcoded French, same precedent as assignment.ts/zone.ts.
//
// Who may acknowledge and lift: Admin/Éditeur of the Operation and its Responsables d'alerte; the
// crew member lifts their own SOS. The server-side triggers (missed Check-in, lost signal, low
// battery) come in the Sortie en solo ticket. A SOS heard by radio gets « pris en charge » back.

// The caller's own active Assignment — the SOS is raised *by the crew member* on *their*
// Moyen, so no assignment means no SOS, whatever the role.
async function requireActiveAssignment(userId: string, operationId: string) {
	const [active] = await db
		.select({ assetId: assignments.assetId, assetName: assets.name })
		.from(assignments)
		.innerJoin(assets, eq(assets.id, assignments.assetId))
		.where(
			and(
				eq(assignments.operationId, operationId),
				eq(assignments.userId, userId),
				isNull(assignments.endedAt),
			),
		)
	if (!active) {
		throw new TRPCError({ code: 'FORBIDDEN', message: NO_ACTIVE_ASSIGNMENT_MESSAGE })
	}
	return active
}

export const alertRouter = router({
	...alertFieldProcedures,

	// The crew member's SOS. Idempotent per Moyen: a SOS already open (or acknowledged) is
	// returned as is (no second row, no second Journal entry), enforced by the partial unique
	// index `alerts_one_active_sos_per_asset_uidx` even under two simultaneous calls.
	raiseSos: protectedProcedure
		// The same attempt confirmed from an SMS, before or after, finds this Alerte.
		.input(raiseSosInputSchema)
		.output(alertSchema)
		.mutation(async ({ ctx, input }) => {
			const userId = ctx.session.user.id
			const { role } = await requireOperationMembership(ctx.session, input.operationId)
			// An Observateur holds no Assignment and never sends a SOS.
			if (role === 'OBSERVER') throw new TRPCError({ code: 'FORBIDDEN' })
			await requireSosAvailable(input.operationId, { checkSosSwitch: true })
			const target = await requireActiveAssignment(userId, input.operationId)

			const { alert } = await openSos({
				operationId: input.operationId,
				assetId: target.assetId,
				userId,
				actorId: userId,
				attemptKey: input.attemptId ? smsSosAttemptKey(input.attemptId) : null,
				position: await lastKnownPosition(target.assetId, userId),
				pauseEndedBy: 'un SOS',
				describe: async (opened) =>
					`${CAUSE_LABELS.sos} de ${await displayName(userId)} (${target.assetName}) : ${formatPosition(opened)}.`,
			})
			return alert
		}),

	// « Je m'en occupe » — Admin/Éditeur or Responsable d'alerte. Idempotent on an already acknowledged Alerte.
	acknowledge: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(alertSchema)
		.mutation(async ({ ctx, input }) => {
			const userId = ctx.session.user.id
			const alert = await requireAlert(input.id)
			const { role } = await requireOperationMembership(ctx.session, alert.operationId)
			if (!(await canRespondToAlerts(alert.operationId, userId, role))) {
				throw new TRPCError({ code: 'FORBIDDEN' })
			}
			if (alert.state === 'acknowledged') return alert
			if (alert.state === 'closed') {
				throw new TRPCError({ code: 'CONFLICT', message: 'Alert is already closed' })
			}

			const [row] = await db
				.update(alerts)
				.set({ state: 'acknowledged', acknowledgedAt: new Date(), acknowledgedBy: userId })
				.where(and(eq(alerts.id, alert.id), eq(alerts.state, 'open')))
				.returning()
			// Someone acknowledged or closed it between the read and the write.
			if (!row) return requireAlert(alert.id)

			await logAlertEvent(
				row,
				userId,
				'ALERT_ACKNOWLEDGED',
				`${CAUSE_LABELS[row.cause]} (${await assetName(row.assetId)}) prise en charge par ${await displayName(userId)}.`,
			)
			emitAlertChanged(row)
			void runInBackground('meshcore.reply', { alertId: row.id }, () => replyTakenInCharge(row))
			return row
		}),

	// Closing by hand (`closeReason = 'lifted'`), same audience as acknowledging plus the crew
	// member for their own SOS. Idempotent. The Moyen stays `available`.
	lift: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(alertSchema)
		.mutation(async ({ ctx, input }) => {
			const userId = ctx.session.user.id
			const alert = await requireAlert(input.id)
			const { role } = await requireOperationMembership(ctx.session, alert.operationId)
			const ownSos = alert.cause === 'sos' && alert.userId === userId && role !== 'OBSERVER'
			if (!ownSos && !(await canRespondToAlerts(alert.operationId, userId, role))) {
				throw new TRPCError({ code: 'FORBIDDEN' })
			}
			if (alert.state === 'closed') return alert

			const [row] = await db
				.update(alerts)
				.set({ state: 'closed', closedAt: new Date(), closedBy: userId, closeReason: 'lifted' })
				.where(and(eq(alerts.id, alert.id), ne(alerts.state, 'closed')))
				.returning()
			if (!row) return requireAlert(alert.id)

			await logAlertEvent(
				row,
				userId,
				'ALERT_CLOSED',
				`${CAUSE_LABELS[row.cause]} (${await assetName(row.assetId)}) levée par ${await displayName(userId)}.`,
			)
			emitAlertChanged(row)
			return row
		}),

	// The App PC's register: open and acknowledged Alertes first (most recent first), then the
	// closed ones. Admin/Éditeur and the Responsables d'alerte, the same rule as the App Terrain's.
	listForOperation: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(z.array(alertSchema.extend({ origin: dataOriginSchema })))
		.query(async ({ ctx, input }) => {
			const { role } = await requireOperationMembership(ctx.session, input.operationId)
			if (!(await canRespondToAlerts(input.operationId, ctx.session.user.id, role))) {
				throw new TRPCError({ code: 'FORBIDDEN' })
			}
			const rows = await db
				.select()
				.from(alerts)
				.where(eq(alerts.operationId, input.operationId))
				.orderBy(sql`(${alerts.state} = 'closed')`, desc(alerts.openedAt))
			return withOrigins(rows)
		}),
})
