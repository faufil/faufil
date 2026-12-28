// What the `/sms` page of the App Coordination shows of a link. The link
// carries only short ids: the Operation is looked for among the caller's own, then each record
// is resolved, its signature checked, and what is already on the server said. Nothing is written.
import {
	alerts,
	and,
	assetPositions,
	assets,
	db,
	eq,
	inArray,
	operationMembers,
	operations,
	smsRelayedRecords,
	users,
} from '@faufil/db'
import {
	type SmsPage,
	type SmsPageRecord,
	type SmsRecord,
	type SmsRecordBlock,
	bytesEqual,
	parseSmsRecordsLink,
	resolveSmsShortId,
	sha256,
	smsRecordKind,
	smsShortId,
	smsSosAttemptKey,
	verifySmsRecord,
} from '@faufil/domain'

import { smsRecordKey } from './sms-record-key'

type Membership = {
	id: string
	name: string
	status: 'PREPARING' | 'ACTIVE' | 'CLOSED'
	role: string
	organizationId: string | null
}

export const smsRecordHash = (record: SmsRecord) =>
	Array.from(sha256(record.bytes), (byte) => byte.toString(16).padStart(2, '0')).join('')

function pick<T extends { id: string }>(rows: T[], shortId: Uint8Array): T | null {
	const match = resolveSmsShortId(
		shortId,
		rows.map((row) => row.id),
	)
	return match.ok ? (rows.find((row) => row.id === match.id) ?? null) : null
}

/** The one Operation of the caller this link names; two with the same short id: none. */
async function findOperation(userId: string, shortId: Uint8Array): Promise<Membership | null> {
	const rows = await db
		.select({
			id: operations.id,
			name: operations.name,
			status: operations.status,
			role: operationMembers.role,
			organizationId: operationMembers.organizationId,
		})
		.from(operationMembers)
		.innerJoin(operations, eq(operations.id, operationMembers.operationId))
		.where(eq(operationMembers.userId, userId))
	const matches = rows.filter((row) => bytesEqual(smsShortId(row.id), shortId))
	return matches.length === 1 ? (matches[0] ?? null) : null
}

async function loadOperation(operationId: string, records: SmsRecord[]) {
	const members = await db
		.select({ id: users.id, name: users.name })
		.from(operationMembers)
		.innerJoin(users, eq(users.id, operationMembers.userId))
		.where(eq(operationMembers.operationId, operationId))
	const assetRows = await db
		.select({ id: assets.id, name: assets.name, organizationId: assets.organizationId })
		.from(assets)
		.where(eq(assets.operationId, operationId))
	const assetIds = assetRows.map((row) => row.id)
	const keys = records.flatMap((r) =>
		r.sosAttemptShortId ? [smsSosAttemptKey(r.sosAttemptShortId)] : [],
	)
	const hashes = records.map(smsRecordHash)
	const [positions, known, received] = await Promise.all([
		assetIds.length
			? db
					.select({ assetId: assetPositions.assetId, capturedAt: assetPositions.lastCapturedAt })
					.from(assetPositions)
					.where(inArray(assetPositions.assetId, assetIds))
			: [],
		keys.length
			? db
					.select({ id: alerts.id, key: alerts.sosAttemptKey })
					.from(alerts)
					.where(and(eq(alerts.operationId, operationId), inArray(alerts.sosAttemptKey, keys)))
			: [],
		db
			.select({
				hash: smsRelayedRecords.recordHash,
				at: smsRelayedRecords.receivedAt,
				viaName: users.name,
			})
			.from(smsRelayedRecords)
			.leftJoin(users, eq(users.id, smsRelayedRecords.viaUserId))
			.where(
				and(
					eq(smsRelayedRecords.operationId, operationId),
					inArray(smsRelayedRecords.recordHash, hashes),
				),
			),
	])
	return { members, assets: assetRows, positions, known, received }
}

type Loaded = Awaited<ReturnType<typeof loadOperation>>

function blockOf(
	operation: Membership,
	asset: Loaded['assets'][number] | null,
	signed: boolean,
): SmsRecordBlock | null {
	if (operation.status === 'CLOSED') return 'operationClosed'
	if (operation.status !== 'ACTIVE') return 'operationNotStarted'
	if (!signed) return 'badSignature'
	if (!asset) return 'unknownAsset'
	const editor = operation.role === 'EDITOR' && operation.organizationId === asset.organizationId
	return operation.role === 'ADMIN' || editor ? null : 'readOnly'
}

function describeRecord(
	operation: Membership,
	loaded: Loaded,
	record: SmsRecord,
	index: number,
): SmsPageRecord {
	const author = pick(loaded.members, record.userShortId)
	const signed =
		author !== null && verifySmsRecord(record, operation.id, smsRecordKey(operation.id, author.id))
	const asset = pick(loaded.assets, record.assetShortId)
	const onMap = asset && loaded.positions.find((row) => row.assetId === asset.id)?.capturedAt
	const key = record.sosAttemptShortId && smsSosAttemptKey(record.sosAttemptShortId)
	const hash = smsRecordHash(record)
	const received = loaded.received.find((row) => row.hash === hash)
	return {
		index,
		kind: smsRecordKind(record),
		asset: asset && { id: asset.id, name: asset.name },
		// An unproven record names nobody: its author short id may be forged.
		authorName: signed ? (author?.name ?? null) : null,
		at: record.at,
		position: record.position,
		message: record.message,
		newerOnMap: record.position && onMap && onMap > record.at ? onMap : null,
		alertId: (key && loaded.known.find((row) => row.key === key)?.id) || null,
		received: received ? { at: received.at, viaName: received.viaName } : null,
		blockedBy: blockOf(operation, asset, signed),
	}
}

export async function readSmsPage(userId: string, link: string): Promise<SmsPage> {
	const parsed = parseSmsRecordsLink(link)
	if (!parsed.ok) {
		return { ok: false, reason: parsed.reason === 'unknownVersion' ? 'unknownVersion' : 'corrupt' }
	}
	const operation = await findOperation(userId, parsed.operationShortId)
	if (!operation) return { ok: false, reason: 'noAccess' }
	const loaded = await loadOperation(operation.id, parsed.records)
	return {
		ok: true,
		operation: { id: operation.id, name: operation.name, status: operation.status },
		records: parsed.records.map((record, index) =>
			describeRecord(operation, loaded, record, index),
		),
	}
}

/** One record of the link, with its Moyen, for `confirmRecord`; null when either is missing. */
export async function smsLinkRecord(operationId: string, link: string, index: number) {
	const parsed = parseSmsRecordsLink(link)
	if (!parsed.ok || !bytesEqual(parsed.operationShortId, smsShortId(operationId))) return null
	const record = parsed.records[index]
	if (!record) return null
	const assetRows = await db
		.select({ id: assets.id })
		.from(assets)
		.where(eq(assets.operationId, operationId))
	const asset = pick(assetRows, record.assetShortId)
	return asset && { record, assetId: asset.id }
}

export async function listSmsReceipts(operationId: string) {
	return db
		.select({
			assetId: smsRelayedRecords.assetId,
			capturedAt: smsRelayedRecords.capturedAt,
			receivedAt: smsRelayedRecords.receivedAt,
			viaName: users.name,
			positionOutcome: smsRelayedRecords.positionOutcome,
			alertId: smsRelayedRecords.alertId,
			messageId: smsRelayedRecords.messageId,
		})
		.from(smsRelayedRecords)
		.leftJoin(users, eq(users.id, smsRelayedRecords.viaUserId))
		.where(eq(smsRelayedRecords.operationId, operationId))
}
