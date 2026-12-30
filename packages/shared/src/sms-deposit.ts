// A phone with internet deposits the records it got by SMS or from its beacon. The server
// checks each signature with its author's key, then answers record by record; a refused
// record does not stop the others and creates nothing. Records go one after the other, in
// the order given, so a SOS that ends a Pause comes before the positions that follow it.
// The same record arriving by several paths counts once: the first deposit keeps its Origine.
import {
	and,
	assets,
	db,
	eq,
	operationMembers,
	operations,
	smsRelayedRecords,
	users,
} from '@faufil/db'
import {
	type RecordChannel,
	type SmsDepositRefusal,
	type SmsDepositResult,
	type SmsRecord,
	decodeDepositedSmsRecord,
	generateId,
	resolveSmsShortId,
	sha256,
	verifySmsRecord,
} from '@faufil/domain'

import { type StatusDefinition, loadStatusDefinitions } from './asset-sheet/status'
import {
	CLOCK_TOLERANCE_MS,
	overlapsPause,
	pausesEndedBySos,
	wasAssigned,
} from './record-deposit-rules'
import { type RelayedRecord, receivedText } from './relayed-record'
import { writeRelayedStatus } from './relayed-status'
import { insertRelayedMessage, openRelayedSos, writeRelayedPosition } from './sms-deposit-effects'
import { smsRecordKey } from './sms-record-key'
import { logSystemEvent } from './system-journal'

interface DepositContext {
	operationId: string
	status: 'PREPARING' | 'ACTIVE' | 'CLOSED' | null
	fieldRepliesEnabled: boolean
	members: Array<{ id: string; name: string; organizationId: string | null; role: string }>
	assets: Array<RelayedRecord['asset']>
	statuses: StatusDefinition[]
	via: RelayedRecord['via']
	channel: RecordChannel
}

async function loadContext(
	operationId: string,
	viaId: string,
	channel: RecordChannel,
): Promise<DepositContext> {
	const [operation] = await db
		.select({ status: operations.status, fieldRepliesEnabled: operations.fieldRepliesEnabled })
		.from(operations)
		.where(eq(operations.id, operationId))
	const members = await db
		.select({
			id: users.id,
			name: users.name,
			organizationId: operationMembers.organizationId,
			role: operationMembers.role,
		})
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
		statuses: await loadStatusDefinitions(operationId),
		via: { id: viaId, name: members.find((member) => member.id === viaId)?.name ?? '' },
		channel,
	}
}

function pick<T extends { id: string }>(rows: T[], shortId: Uint8Array): T | null {
	const match = resolveSmsShortId(
		shortId,
		rows.map((row) => row.id),
	)
	return match.ok ? (rows.find((row) => row.id === match.id) ?? null) : null
}

const toHex = (bytes: Uint8Array) =>
	Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

type Identified = { ok: true; relayed: RelayedRecord } | { ok: false; reason: SmsDepositRefusal }
/** `paused`: the record was written during a Pause of its Moyen. */
type Checked =
	| { ok: true; relayed: RelayedRecord; paused: boolean }
	| { ok: false; reason: SmsDepositRefusal }

// The roles `asset.setMyStatus` lets through: an Observateur only reads, by SMS or by beacon too.
const STATUS_ROLES = new Set(['ADMIN', 'EDITOR', 'MEMBER', 'ACTEUR'])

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
	const status = record.statusShortId ? pick(context.statuses, record.statusShortId) : null
	if (record.statusShortId && !status) return refuse('unknownStatus')
	if (status && !STATUS_ROLES.has(member.role)) return refuse('readOnlyRole')
	const relayed: RelayedRecord = {
		operationId: context.operationId,
		record,
		hash: toHex(sha256(record.bytes)),
		author: { id: member.id, name: member.name, organizationId },
		asset,
		status,
		via: context.via,
		channel: context.channel,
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
	if (!(await wasAssigned(context.operationId, author.id, asset.id, record.at))) {
		return refuse('notAssigned')
	}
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
			authorUserId: relayed.author.id,
			capturedAt: relayed.record.at,
			channel: relayed.channel.kind,
			connectorType: relayed.channel.kind === 'beacon' ? relayed.channel.connectorType : null,
			hops: relayed.channel.kind === 'beacon' ? relayed.channel.hops : null,
		})
		.onConflictDoNothing()
		.returning({ id: smsRelayedRecords.id })
	return claim?.id ?? null
}

async function writeEffects(
	context: DepositContext,
	{ relayed, paused }: Checked & { ok: true },
	recordId: string,
) {
	const { record } = relayed
	const sos = record.sosAttemptShortId
		? await openRelayedSos(relayed, record.sosAttemptShortId, recordId)
		: null
	// The status before the position: a SOS ended the Pause, the status then says what follows.
	const status = relayed.status
		? await writeRelayedStatus(relayed, relayed.status, recordId, receivedText(relayed))
		: null
	// A position read while in Pause is not the Moyen's: the SOS that ended it keeps it.
	const position = record.position && !paused ? await writeRelayedPosition(relayed, recordId) : null
	// With the field's replies off, a SOS's message stays in its Alerte's Journal entry only.
	const toFil = record.message && context.fieldRepliesEnabled
	const message = toFil ? await insertRelayedMessage(relayed, !paused, recordId) : null
	return { sos, status, position, message }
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
	const effects = await writeEffects(context, checked, claimId).catch(async (error) => {
		await db.delete(smsRelayedRecords).where(eq(smsRelayedRecords.id, claimId))
		throw error
	})
	const { sos, status, position, message } = effects
	const ids = { alertId: sos?.alertId ?? null, messageId: message?.messageId ?? null }
	await db
		.update(smsRelayedRecords)
		.set({ positionOutcome: position, statusOutcome: status, ...ids })
		.where(eq(smsRelayedRecords.id, claimId))
	const changed = position === 'current' || status === 'current'
	if (sos?.created || message?.created || changed) return result(index, 'accepted', ids)
	const older = position === 'history' || status === 'history'
	return result(index, older ? 'older' : 'known', ids)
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
	channel: RecordChannel = { kind: 'sms' },
): Promise<SmsDepositResult[]> {
	const context = await loadContext(operationId, viaId, channel)
	const results: SmsDepositResult[] = []
	for (const [index, encoded] of records.entries()) {
		results.push(await depositOne(context, encoded, index))
	}
	// Once per deposit, without the records. An unknown author is as unverifiable as a bad signature.
	const unverified = new Set<SmsDepositRefusal>(['badSignature', 'unknownAuthor'])
	const forged = results.filter((entry) => entry.reason && unverified.has(entry.reason)).length
	if (forged > 0) {
		const s = forged > 1 ? 's' : ''
		const path = channel.kind === 'sms' ? 'par SMS' : 'par balise'
		logSystemEvent({
			operationId,
			actorId: viaId,
			code: 'SMS_RECORDS_REFUSED',
			description: `${forged} fiche${s} reçue${s} ${path} refusée${s} : signature invalide ou auteur inconnu. Dépôt de ${context.via.name}.`,
			visibility: 'OPERATION',
		})
	}
	return results
}
