// Opening a SOS: the crew's own (`alert.raiseSos`), the one confirmed from an SMS, the deposited one.
// One SOS opens one Alerte: an attempt already known returns its Alerte, even closed, and
// a Moyen with an active SOS returns that one. Two unique indexes hold it under a race.
import {
	alerts,
	and,
	assetStatusDefinitions,
	assets,
	db,
	eq,
	isNull,
	ne,
	operations,
} from '@faufil/db'
import { type Alert, generateId } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { logAlertEvent } from './alert-journal'
import { assetStatusJournalLabel } from './asset-status-journal-label'
import { requireRow, updateReturning } from './db-helpers'
import { emitAlertChanged, emitAssetUpdated } from './realtime-events'
import { logSystemEvent } from './system-journal'

// A SOS opens only on an ACTIVE Operation. The crew's own SOS also needs the Operation's SOS
// switch; a SOS already sent by SMS is confirmed even if it was turned off since.
export async function requireSosAvailable(
	operationId: string,
	{ checkSosSwitch }: { checkSosSwitch: boolean },
) {
	const [operation] = await db
		.select({ status: operations.status, sosEnabled: operations.sosEnabled })
		.from(operations)
		.where(eq(operations.id, operationId))
	if (!operation) throw new TRPCError({ code: 'NOT_FOUND' })
	if (operation.status !== 'ACTIVE') {
		throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'Operation is not active' })
	}
	if (checkSosSwitch && !operation.sosEnabled) {
		throw new TRPCError({ code: 'FORBIDDEN', message: 'SOS is disabled on this Operation' })
	}
}

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

// The SOS ends the Pause: a Moyen `unavailable` goes back to `available`,
// so `position-sync`'s Pause guard accepts the positions that follow. It stays
// `available` after the SOS is lifted. Returns the new status row when it switched.
async function endPauseInTransaction(tx: Transaction, operationId: string, assetId: string) {
	const [current] = await tx
		.select({ code: assetStatusDefinitions.code })
		.from(assets)
		.innerJoin(assetStatusDefinitions, eq(assetStatusDefinitions.id, assets.statusId))
		.where(eq(assets.id, assetId))
	if (current?.code !== 'unavailable') return null

	const sameOperation = eq(assetStatusDefinitions.operationId, operationId)
	const [available] = await tx
		.select()
		.from(assetStatusDefinitions)
		.where(and(sameOperation, eq(assetStatusDefinitions.code, 'available')))
	if (!available) return null

	const asset = await updateReturning(
		tx.update(assets).set({ statusId: available.id }).where(eq(assets.id, assetId)).returning(),
	)
	return { asset, status: available }
}

// The Alerte this SOS already has: same attempt in this Operation (any state), else the
// Moyen's active SOS, which then keeps the attempt when it had none: once lifted, the same
// attempt arriving by the other path still finds it.
async function findExistingSos(operationId: string, assetId: string, attemptKey: string | null) {
	if (attemptKey) {
		const [sameAttempt] = await db
			.select()
			.from(alerts)
			.where(and(eq(alerts.operationId, operationId), eq(alerts.sosAttemptKey, attemptKey)))
		if (sameAttempt) return sameAttempt
	}
	const [active] = await db
		.select()
		.from(alerts)
		.where(and(eq(alerts.assetId, assetId), eq(alerts.cause, 'sos'), ne(alerts.state, 'closed')))
	if (!active || !attemptKey || active.sosAttemptKey) return active
	const stamped = await db
		.update(alerts)
		.set({ sosAttemptKey: attemptKey })
		.where(and(eq(alerts.id, active.id), isNull(alerts.sosAttemptKey)))
		.returning()
		// Another Alerte took this attempt meanwhile: the unique index refuses a second one.
		.catch((error: unknown) => (isUniqueViolation(error) ? [] : Promise.reject(error)))
	return stamped[0] ?? active
}

const isUniqueViolation = (error: unknown) =>
	(error as { cause?: { code?: string } } | null)?.cause?.code === '23505' ||
	(error as { code?: string } | null)?.code === '23505'

export interface SosToOpen {
	operationId: string
	assetId: string
	/** The person in danger, when known. */
	userId: string | null
	/** Who opens it: the crew member, or the Admin/Éditeur confirming an SMS. */
	actorId: string
	attemptKey: string | null
	relayedRecordId?: string // A SOS deposited from a record
	position: Pick<Alert, 'lastLat' | 'lastLon' | 'lastCapturedAt' | 'lastBatteryLevel'>
	/** Says where the Pause ended, after « fin de la Pause par ». */
	pauseEndedBy: string
	/** The ALERT_RAISED Journal text, from the Alerte just opened. */
	describe: (alert: Alert) => Promise<string>
}

export async function openSos(sos: SosToOpen): Promise<{ alert: Alert; created: boolean }> {
	const existing = await findExistingSos(sos.operationId, sos.assetId, sos.attemptKey)
	if (existing) return { alert: existing, created: false }

	const opened = await db.transaction(async (tx) => {
		const [row] = await tx
			.insert(alerts)
			.values({
				id: generateId(),
				operationId: sos.operationId,
				assetId: sos.assetId,
				userId: sos.userId,
				cause: 'sos',
				sosAttemptKey: sos.attemptKey,
				relayedRecordId: sos.relayedRecordId ?? null,
				...sos.position,
			})
			.onConflictDoNothing()
			.returning()
		// Lost the race against a simultaneous SOS on the same Moyen or the same attempt.
		if (!row) return null
		const ended = await endPauseInTransaction(tx, sos.operationId, sos.assetId)
		return { alert: row, ended }
	})
	if (!opened) {
		const winner = await findExistingSos(sos.operationId, sos.assetId, sos.attemptKey)
		return { alert: requireRow(winner), created: false }
	}

	const { alert, ended } = opened
	if (ended) {
		await logSystemEvent({
			operationId: sos.operationId,
			actorId: sos.actorId,
			code: 'ASSET_STATUS_CHANGED',
			description: `${ended.asset.name} → ${assetStatusJournalLabel(ended.status)} (fin de la Pause par ${sos.pauseEndedBy}).`,
			visibility: 'OPERATION',
			targetType: 'asset',
			targetId: ended.asset.id,
			targetLabel: ended.asset.name,
			newStatusCode: ended.status.code ?? undefined,
			relayedRecordId: sos.relayedRecordId,
		})
		emitAssetUpdated(ended.asset)
	}
	const raised = await sos.describe(alert)
	await logAlertEvent(alert, sos.actorId, 'ALERT_RAISED', raised, sos.relayedRecordId)
	emitAlertChanged(alert)
	return { alert, created: true }
}
