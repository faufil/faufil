// What an accepted record writes. Its signature proved who wrote it, so nobody confirms:
// the SOS opens its Alerte, the position goes to the Moyen or its history, the message enters
// the fil. Each row keeps the record's id as its Origine; its Journal entry says the path
// (SMS or beacon) and through whose phone (« via »).
import { assignments, db, eq, messages, operationMembers, users } from '@faufil/db'
import { type Alert, messageJournalText, smsSosAttemptKey } from '@faufil/domain'

import { logAlertEvent } from './alert-journal'
import { requireRow } from './db-helpers'
import { describeManualPlacement } from './manual-placement-text'
import { writeManualPosition } from './manual-position'
import { afterManualPositionMoved } from './manual-position-effects'
import { withAuthorImage } from './profile-image'
import { realtimeEventBus } from './realtime-events'
import { type RelayedRecord, pathText, receivedText } from './relayed-record'
import { withAttachments } from './routers/message-attachment-rows'
import { authorAssetJoin, authorRoleJoin } from './routers/message-author-joins'
import { messageRowColumns, withDescending } from './routers/message-rows'
import { describeSmsSos, smsSosPosition } from './sms-sos-text'
import { openSos } from './sos-opening'
import { logSystemEvent } from './system-journal'

/** The first of the SMS and the phone's queue opens the Alerte, the other finds it. */
export async function openRelayedSos(
	relayed: RelayedRecord,
	attemptShortId: Uint8Array,
	recordId: string,
): Promise<{ alertId: string; created: boolean }> {
	const { record, author, asset } = relayed
	const position = await smsSosPosition(record, asset.id, author.id)
	const text = (again: boolean, place: Alert) =>
		describeSmsSos(
			{
				who: `de ${author.name} (${asset.name})`,
				by: ` via ${relayed.via.name}`,
				path: pathText(relayed),
				message: record.message,
				again,
			},
			place,
		)
	const { alert, created } = await openSos({
		operationId: relayed.operationId,
		assetId: asset.id,
		userId: author.id,
		actorId: author.id,
		attemptKey: smsSosAttemptKey(attemptShortId),
		relayedRecordId: recordId,
		position,
		pauseEndedBy: `un SOS reçu ${pathText(relayed)}`,
		describe: async (opened) => text(false, opened),
	})
	if (!created) {
		const again = text(true, { ...alert, ...position })
		await logAlertEvent(alert, author.id, 'ALERT_SMS_RECEIVED', again, recordId)
	}
	return { alertId: alert.id, created }
}

/** The newest position wins; an older one enters the history and the Journal. */
export async function writeRelayedPosition(
	relayed: RelayedRecord,
	recordId: string,
): Promise<'current' | 'history'> {
	const { record, asset, author } = relayed
	const position = requireRow(record.position)
	// `other`, not `sms`: that source refuses a Moyen paused now, while a relayed record is
	// refused for a Pause at its own time, which the deposit already checked.
	const { saved, capturedAt } = await writeManualPosition({
		operationId: relayed.operationId,
		assetId: asset.id,
		lat: position.lat,
		lon: position.lon,
		capturedAt: record.at,
		source: 'other',
		relayedRecordId: recordId,
	})
	const received = `reçue ${pathText(relayed)}`
	const placement = { source: 'sms' as const, capturedAt, current: saved !== null, received }
	logSystemEvent({
		operationId: relayed.operationId,
		actorId: author.id,
		code: 'ASSET_POSITION_SET',
		description: `${describeManualPlacement(asset.name, placement)} Via ${relayed.via.name}.`,
		visibility: 'OPERATION',
		targetType: 'asset',
		targetId: asset.id,
		targetLabel: asset.name,
		relayedRecordId: recordId,
	})
	if (!saved) return 'history'
	afterManualPositionMoved(saved, asset.organizationId)
	return 'current'
}

/** A UUID (version 8) taken from the record's hash: the same record gives the same Message. */
export function messageIdOfRecord(hash: string): string {
	const bytes = Array.from({ length: 16 }, (_, i) =>
		Number.parseInt(hash.slice(2 * i, 2 * i + 2), 16),
	)
	bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x80 // version 8
	bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80 // RFC 9562 variant
	const hex = bytes.map((byte) => byte.toString(16).padStart(2, '0')).join('')
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/**
 * The message enters the fil « Équipe » of the author's Moyen, or the Moyen's own fil when it
 * has no Équipe, at the time it was written. `withPosition` is false for a Moyen in Pause.
 */
export async function insertRelayedMessage(
	relayed: RelayedRecord,
	withPosition: boolean,
	recordId: string,
): Promise<{ messageId: string; created: boolean }> {
	const { record, author, asset } = relayed
	const id = messageIdOfRecord(relayed.hash)
	const position = withPosition && record.position
	const inserted = await db
		.insert(messages)
		.values({
			id,
			operationId: relayed.operationId,
			targetType: asset.teamId ? 'team' : 'asset',
			targetTeamId: asset.teamId,
			targetAssetId: asset.teamId ? null : asset.id,
			authorId: author.id,
			authorOrganizationId: author.organizationId,
			text: requireRow(record.message),
			lat: position ? position.lat : null,
			lon: position ? position.lon : null,
			capturedAt: position ? record.at : null,
			writtenAt: record.at,
			relayedRecordId: recordId,
		})
		.onConflictDoNothing({ target: messages.id })
		.returning({ id: messages.id })
	if (inserted.length === 0) return { messageId: id, created: false }

	const [selected] = await db
		.select(messageRowColumns)
		.from(messages)
		.innerJoin(users, eq(users.id, messages.authorId))
		.leftJoin(assignments, authorAssetJoin())
		.leftJoin(operationMembers, authorRoleJoin())
		.where(eq(messages.id, id))
	const [row] = await withAttachments([withDescending(withAuthorImage(requireRow(selected)))], {
		hideNames: false,
	})
	const message = requireRow(row)
	realtimeEventBus.emit('event', { type: 'message.created', ...message })
	logSystemEvent({
		operationId: relayed.operationId,
		actorId: author.id,
		code: message.isDescending ? 'MESSAGE_SENT' : 'UPSTREAM_MESSAGE_SENT',
		description: `${message.authorName}: ${messageJournalText(message.text, [])} (${receivedText(relayed)})`,
		visibility: 'ORGANIZATION',
		targetType: 'message',
		targetId: id,
		occurredAt: message.writtenAt,
		relayedRecordId: recordId,
	})
	return { messageId: id, created: true }
}
