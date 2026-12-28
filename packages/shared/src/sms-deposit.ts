// A phone with internet deposits the records it got by SMS. The server
// checks each signature with its author's key, then answers record by record; a refused
// record does not stop the others and creates nothing. Records go one after the other, in
// the order given, so a SOS that ends a Pause comes before the positions that follow it.
import {
	alerts,
	and,
	assets,
	assignments,
	db,
	eq,
	gte,
	isNull,
	lte,
	operationMembers,
	operations,
	or,
	smsRelayedRecords,
	users,
} from '@faufil/db'
import {
	type SmsDepositRefusal,
	type SmsDepositResult,
	type SmsRecord,
	decodeDepositedSmsRecord,
	generateId,
	resolveSmsShortId,
	sha256,
	verifySmsRecord,
} from '@faufil/domain'

import { type PauseInterval, resolveAssetPauseIntervals } from './position-report'
import {
	type RelayedRecord,
	insertRelayedMessage,
	openRelayedSos,
	writeRelayedPosition,
} from './sms-deposit-effects'
import { smsRecordKey } from './sms-record-key'
import { logSystemEvent } from './system-journal'

// The record keeps whole minutes, and a phone's clock may run a little ahead.
const CLOCK_TOLERANCE_MS = 60_000

interface DepositContext {
	operationId: string
	status: 'PREPARING' | 'ACTIVE' | 'CLOSED' | null
	fieldRepliesEnabled: boolean
	members: Array<{ id: string; name: string; organizationId: string | null }>
	assets: Array<RelayedRecord['asset']>
	via: RelayedRecord['via']
}

async function loadContext(operationId: string, viaId: string): Promise<DepositContext> {
	const [operation] = await db
		.select({ status: operations.status, fieldRepliesEnabled: operations.fieldRepliesEnabled })
		.from(operations)
		.where(eq(operations.id, operationId))
	const members = await db
		.select({ id: users.id, name: users.name, organizationId: operationMembers.organizationId })
		.from(operationMembers)
		.innerJoin(users, eq(users.id, operationMembers.userId))
		.where(eq(operationMembers.operationId, operationId))
	const assetRows = await db
		.select({
			id: assets.id,
			name: assets.name,
			organizationId: assets.organizationId,
			teamId: assets.teamId,
		})
		.from(assets)
		.where(eq(assets.operationId, operationId))
	return {
		operationId,
		status: operation?.status ?? null,
		fieldRepliesEnabled: operation?.fieldRepliesEnabled ?? false,
		members,
		assets: assetRows,
		via: { id: viaId, name: members.find((member) => member.id === viaId)?.name ?? '' },
	}
}

function pick<T extends { id: string }>(rows: T[], shortId: Uint8Array): T | null {
	const match = resolveSmsShortId(
		shortId,
		rows.map((row) => row.id),
	)
	return match.ok ? (rows.find((row) => row.id === match.id) ?? null) : null
}

/** The author was on this Moyen at the record's time (a minute of the record's rounding). */
async function wasAssigned(context: DepositContext, userId: string, assetId: string, at: Date) {
	const [row] = await db
		.select({ id: assignments.id })
		.from(assignments)
		.where(
			and(
				eq(assignments.operationId, context.operationId),
				eq(assignments.userId, userId),
				eq(assignments.assetId, assetId),
				lte(assignments.startedAt, new Date(at.getTime() + CLOCK_TOLERANCE_MS)),
				or(isNull(assignments.endedAt), gte(assignments.endedAt, at)),
			),
		)
		.limit(1)
	return row !== undefined
}

// The record keeps the minute only: a Pause that starts or ends within it counts, since in Pause
// only the SOS goes by SMS.
function overlapsPause(intervals: PauseInterval[], at: Date): boolean {
	const minuteEnd = at.getTime() + 60_000
	return intervals.some(
		({ start, end }) => start.getTime() < minuteEnd && (end === null || end > at),
	)
}

// A SOS ends the Pause. Relayed, it reaches the server late, so the Pause ends at
// the SOS's own time (from its record, or its opening for the queue's), not at the deposit:
// the positions sent after it are not in Pause.
async function pausesEndedBySos(assetId: string): Promise<PauseInterval[]> {
	const intervals = await resolveAssetPauseIntervals(assetId)
	const raised = await db
		.select({ capturedAt: alerts.lastCapturedAt, openedAt: alerts.openedAt })
		.from(alerts)
		.where(and(eq(alerts.assetId, assetId), eq(alerts.cause, 'sos')))
	const times = raised.flatMap((row) =>
		row.capturedAt ? [row.capturedAt, row.openedAt] : [row.openedAt],
	)
	return intervals.map(({ start, end }) => {
		const cut = times.filter((time) => time >= start && (end === null || time < end))
		if (cut.length === 0) return { start, end }
		return { start, end: new Date(Math.min(...cut.map((time) => time.getTime()))) }
	})
}

const toHex = (bytes: Uint8Array) =>
	Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

type Identified = { ok: true; relayed: RelayedRecord } | { ok: false; reason: SmsDepositRefusal }
/** `paused`: the record was written during a Pause of its Moyen. */
type Checked =
	| { ok: true; relayed: RelayedRecord; paused: boolean }
	| { ok: false; reason: SmsDepositRefusal }

const refuse = (reason: SmsDepositRefusal) => ({ ok: false as const, reason })

/** Who wrote it, whether the signature holds, and for which Moyen. Nothing is read twice. */
function identify(context: DepositContext, record: SmsRecord): Identified {
	const member = pick(context.members, record.userShortId)
	const organizationId = member?.organizationId
	if (!member || !organizationId) return refuse('unknownAuthor')
	const key = smsRecordKey(context.operationId, member.id)
	if (!verifySmsRecord(record, context.operationId, key)) return refuse('badSignature')
	const asset = pick(context.assets, record.assetShortId)
	if (!asset) return refuse('unknownAsset')
	const relayed: RelayedRecord = {
		operationId: context.operationId,
		record,
		hash: toHex(sha256(record.bytes)),
		author: { id: member.id, name: member.name, organizationId },
		asset,
		via: context.via,
	}
	return { ok: true, relayed }
}

/** And the Operation's own rules, once the author is proven. */
async function checkRules(
	context: DepositContext,
	{ relayed }: Identified & { ok: true },
): Promise<Checked> {
	const { record, author, asset } = relayed
	if (record.at.getTime() > Date.now() + CLOCK_TOLERANCE_MS) return refuse('future')
	if (context.status === 'CLOSED') return refuse('operationClosed')
	if (context.status !== 'ACTIVE') return refuse('operationNotStarted')
	if (!(await wasAssigned(context, author.id, asset.id, record.at))) return refuse('notAssigned')
	const sos = record.sosAttemptShortId !== null
	const paused = overlapsPause(await pausesEndedBySos(asset.id), record.at)
	if (paused && !sos) return refuse('paused')
	if (record.message && !sos && !context.fieldRepliesEnabled) return refuse('repliesDisabled')
	return { ok: true, relayed, paused }
}

const result = (
	index: number,
	status: SmsDepositResult['status'],
	ids: { alertId?: string | null; messageId?: string | null; reason?: SmsDepositRefusal } = {},
): SmsDepositResult => ({
	index,
	status,
	reason: ids.reason ?? null,
	alertId: ids.alertId ?? null,
	messageId: ids.messageId ?? null,
})

async function knownRecord(operationId: string, hash: string) {
	const [row] = await db
		.select({ alertId: smsRelayedRecords.alertId, messageId: smsRelayedRecords.messageId })
		.from(smsRelayedRecords)
		.where(
			and(eq(smsRelayedRecords.operationId, operationId), eq(smsRelayedRecords.recordHash, hash)),
		)
	return row
}

// The record's row is claimed first: of two phones depositing it at once, or of a retry, one
// writes, the other answers « known ». An effect that fails gives the claim back.
async function claimRecord(relayed: RelayedRecord): Promise<string | null> {
	const [claim] = await db
		.insert(smsRelayedRecords)
		.values({
			id: generateId(),
			operationId: relayed.operationId,
			recordHash: relayed.hash,
			assetId: relayed.asset.id,
			viaUserId: relayed.via.id,
			capturedAt: relayed.record.at,
		})
		.onConflictDoNothing()
		.returning({ id: smsRelayedRecords.id })
	return claim?.id ?? null
}

async function writeEffects(context: DepositContext, { relayed, paused }: Checked & { ok: true }) {
	const { record } = relayed
	const sos = record.sosAttemptShortId
		? await openRelayedSos(relayed, record.sosAttemptShortId)
		: null
	// A position read while in Pause is not the Moyen's: the SOS that ended it keeps it.
	const position = record.position && !paused ? await writeRelayedPosition(relayed) : null
	// With the field's replies off, a SOS's message stays in its Alerte's Journal entry only.
	const toFil = record.message && context.fieldRepliesEnabled
	const message = toFil ? await insertRelayedMessage(relayed, !paused) : null
	return { sos, position, message }
}

async function applyRecord(
	context: DepositContext,
	checked: Checked & { ok: true },
	index: number,
) {
	const claimId = await claimRecord(checked.relayed)
	if (!claimId) {
		return result(index, 'known', await knownRecord(context.operationId, checked.relayed.hash))
	}
	const { sos, position, message } = await writeEffects(context, checked).catch(async (error) => {
		await db.delete(smsRelayedRecords).where(eq(smsRelayedRecords.id, claimId))
		throw error
	})
	const ids = { alertId: sos?.alertId ?? null, messageId: message?.messageId ?? null }
	await db
		.update(smsRelayedRecords)
		.set({ positionOutcome: position, ...ids })
		.where(eq(smsRelayedRecords.id, claimId))
	if (sos?.created || message?.created || position === 'current')
		return result(index, 'accepted', ids)
	return result(index, position === 'history' ? 'older' : 'known', ids)
}

async function depositOne(context: DepositContext, encoded: string, index: number) {
	const record = decodeDepositedSmsRecord(encoded)
	if (!record) return result(index, 'refused', { reason: 'corrupt' })
	const identified = identify(context, record)
	if (!identified.ok) return result(index, 'refused', { reason: identified.reason })
	const known = await knownRecord(context.operationId, identified.relayed.hash)
	if (known) return result(index, 'known', known)
	const checked = await checkRules(context, identified)
	if (!checked.ok) return result(index, 'refused', { reason: checked.reason })
	return applyRecord(context, checked, index)
}

export async function depositSmsRecords(
	operationId: string,
	viaId: string,
	records: readonly string[],
): Promise<SmsDepositResult[]> {
	const context = await loadContext(operationId, viaId)
	const results: SmsDepositResult[] = []
	for (const [index, encoded] of records.entries()) {
		results.push(await depositOne(context, encoded, index))
	}
	// Once per deposit, without the records: what they say cannot be trusted.
	// An author nobody matches is as unverifiable as a bad signature.
	const unverified = new Set<SmsDepositRefusal>(['badSignature', 'unknownAuthor'])
	const forged = results.filter((entry) => entry.reason && unverified.has(entry.reason)).length
	if (forged > 0) {
		logSystemEvent({
			operationId,
			actorId: viaId,
			code: 'SMS_RECORDS_REFUSED',
			description: `${forged} fiche${forged > 1 ? 's' : ''} reçue${forged > 1 ? 's' : ''} par SMS refusée${forged > 1 ? 's' : ''} : signature invalide ou auteur inconnu. Dépôt de ${context.via.name}.`,
			visibility: 'OPERATION',
		})
	}
	return results
}
