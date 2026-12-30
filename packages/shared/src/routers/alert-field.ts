import { alerts, and, db, desc, eq, logEntries, ne } from '@faufil/db'
import {
	type Alert,
	type OperationRole,
	alertSchema,
	dataOriginSchema,
	isPcRole,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { alertAsOfEntry } from '../alert-as-of-entry'
import { assetName, displayName } from '../alert-journal'
import { isAlertResponder } from '../alert-responders'
import { requireOperationMembership } from '../authorization'
import { requireRow } from '../db-helpers'
import { withOrigins } from '../record-origin-read'
import { protectedProcedure } from '../trpc'

type AlertRow = Alert & { relayedRecordId?: string | null } // Its Origine

export async function requireAlert(id: string): Promise<AlertRow> {
	const [row] = await db.select().from(alerts).where(eq(alerts.id, id))
	if (!row) throw new TRPCError({ code: 'NOT_FOUND' })
	return row
}

// The App Terrain's Alerte screen: an Alerte with the names the screen shows (the Moyen, the
// crew member, whoever took it in charge) and its Origine. Read by Admin/Éditeur and the
// Responsables d'alerte, with or without an Assignment of their own.
const alertDetailSchema = alertSchema.extend({
	assetName: z.string(),
	userName: z.string().nullable(),
	acknowledgedByName: z.string().nullable(),
	origin: dataOriginSchema,
})
type AlertDetail = z.infer<typeof alertDetailSchema>

// How many closed Alertes the list keeps under the active ones: enough to see what just
// ended, not a history (the Journal is that).
const CLOSED_ALERTS_SHOWN = 10

export async function canRespondToAlerts(
	operationId: string,
	userId: string,
	role: OperationRole,
): Promise<boolean> {
	if (role === 'OBSERVER') return false
	return isPcRole(role) || (await isAlertResponder(operationId, userId))
}

async function withNames(rows: AlertRow[]): Promise<AlertDetail[]> {
	const names = new Map<string, string>()
	const ids = [...new Set(rows.flatMap((row) => [row.userId, row.acknowledgedBy]))].filter(
		(id): id is string => id !== null,
	)
	for (const id of ids) names.set(id, await displayName(id))
	const assetNames = new Map<string, string>()
	for (const assetId of new Set(rows.map((row) => row.assetId))) {
		assetNames.set(assetId, await assetName(assetId))
	}
	return (await withOrigins(rows)).map((row) => ({
		...row,
		assetName: assetNames.get(row.assetId) ?? '',
		userName: row.userId ? (names.get(row.userId) ?? null) : null,
		acknowledgedByName: row.acknowledgedBy ? (names.get(row.acknowledgedBy) ?? null) : null,
	}))
}

async function requireAlertReader(
	alert: Alert,
	userId: string,
	session: Parameters<typeof requireOperationMembership>[0],
) {
	const { role } = await requireOperationMembership(session, alert.operationId)
	if (!(await canRespondToAlerts(alert.operationId, userId, role))) {
		throw new TRPCError({ code: 'FORBIDDEN' })
	}
}

// Spread into `alertRouter` (alert.ts), kept apart to hold that file under its size ratchet.
export const alertFieldProcedures = {
	// The Alertes of an Operation for the phone of a Responsable d'alerte or an
	// Admin/Éditeur: the active ones (open, acknowledged), then the last few closed.
	// `canRespond: false` (a plain crew member) answers an empty list rather than an
	// error, so the App Terrain asks without caring who the caller is.
	listForResponder: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(z.object({ canRespond: z.boolean(), alerts: z.array(alertDetailSchema) }))
		.query(async ({ ctx, input }) => {
			const userId = ctx.session.user.id
			const { role } = await requireOperationMembership(ctx.session, input.operationId)
			if (!(await canRespondToAlerts(input.operationId, userId, role))) {
				return { canRespond: false, alerts: [] }
			}
			const active = await db
				.select()
				.from(alerts)
				.where(and(eq(alerts.operationId, input.operationId), ne(alerts.state, 'closed')))
				.orderBy(desc(alerts.openedAt))
			const closed = await db
				.select()
				.from(alerts)
				.where(and(eq(alerts.operationId, input.operationId), eq(alerts.state, 'closed')))
				.orderBy(desc(alerts.closedAt))
				.limit(CLOSED_ALERTS_SHOWN)
			return { canRespond: true, alerts: await withNames([...active, ...closed]) }
		}),

	// One Alerte, same audience as the list.
	get: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(alertDetailSchema)
		.query(async ({ ctx, input }) => {
			const alert = await requireAlert(input.id)
			await requireAlertReader(alert, ctx.session.user.id, ctx.session)
			const [detail] = await withNames([alert])
			return requireRow(detail)
		}),

	// A push carries the Journal entry's id, never the Alerte's. The
	// entry targets the Moyen, so the Alerte it speaks of is that Moyen's most recent one
	// (the open one when there is one). Null when the entry is not an Alerte's.
	forLogEntry: protectedProcedure
		.input(z.object({ logEntryId: z.string().uuid() }))
		.output(alertDetailSchema.nullable())
		.query(async ({ ctx, input }) => {
			const [entry] = await db
				.select({
					operationId: logEntries.operationId,
					targetId: logEntries.targetId,
					code: logEntries.code,
					createdAt: logEntries.createdAt,
				})
				.from(logEntries)
				.where(eq(logEntries.id, input.logEntryId))
			if (!entry) throw new TRPCError({ code: 'NOT_FOUND' })
			const { role } = await requireOperationMembership(ctx.session, entry.operationId)
			if (!(await canRespondToAlerts(entry.operationId, ctx.session.user.id, role))) {
				throw new TRPCError({ code: 'FORBIDDEN' })
			}
			if (!entry.code?.startsWith('ALERT_')) return null
			const row = await alertAsOfEntry(entry)
			if (!row) return null
			const [detail] = await withNames([row])
			return requireRow(detail)
		}),
}
