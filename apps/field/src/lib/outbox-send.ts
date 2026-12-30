import { sendableAttachmentIds } from './attachment-no-room'
import { raiseAndKeepSos } from './own-sos'
import type { OutboxEntry } from './poi-outbox'
import { depositReceivedRecords } from './received-records/deposit'
import { recordDelivered } from './sent-log-store'
import { sendSoloEntry } from './solo-outbox-send'
import { sendTourAdvance } from './tour-advance-outbox'
import type { useTRPCClient } from './trpc'

// Out of useFieldOutbox.ts so the sign-out path sends an entry as the live loop does.
export type OutboxTrpcClient = ReturnType<typeof useTRPCClient>

// Resolves once the server answered, and only then records the write as received.
export async function sendOutboxEntry(
	trpcClient: OutboxTrpcClient,
	entry: OutboxEntry,
): Promise<void> {
	await sendRequest(trpcClient, entry)
	// Awaited so the sign-out drain finishes its record before the wipe. A failure only
	// costs the « Envois » list its line.
	await recordDelivered(entry).catch(() => undefined)
}

async function sendRequest(trpcClient: OutboxTrpcClient, entry: OutboxEntry): Promise<void> {
	switch (entry.kind) {
		case 'poi-create':
			await trpcClient.poi.create.mutate({
				// The id fixed before the first attempt — what makes a resend the same POI
				// rather than a second one.
				id: entry.id,
				operationId: entry.operationId,
				...entry.payload,
			})
			return
		case 'asset-set-status':
			await trpcClient.asset.setMyStatus.mutate({
				operationId: entry.operationId,
				statusId: entry.statusId,
			})
			return
		case 'poi-mark-arrived':
			await trpcClient.poiAssignment.markArrived.mutate({
				id: entry.poiAssignmentId,
				detected: entry.detected,
				// A queued arrival keeps the time it happened.
				capturedAt: new Date(entry.createdAt),
			})
			return
		case 'poi-acknowledge':
			await trpcClient.poiAssignment.acknowledge.mutate({ id: entry.poiAssignmentId })
			return
		case 'poi-unassign':
			await trpcClient.poiAssignment.unassign.mutate({ id: entry.poiAssignmentId })
			return
		case 'poi-self-assign':
			await trpcClient.poiAssignment.assign.mutate({
				// The id fixed before the first attempt — what makes a resend the same
				// dispatch rather than a second one.
				id: entry.id,
				poiId: entry.poiId,
				assetId: entry.assetId,
			})
			return
		case 'tour-advance':
			return sendTourAdvance(trpcClient, entry)
		case 'sos-raise':
			return raiseAndKeepSos(trpcClient, entry.operationId)
		case 'records-deposit':
			return depositReceivedRecords(trpcClient, entry.operationId)
		case 'solo-check-in':
		case 'solo-end':
		case 'solo-extend':
			return sendSoloEntry(trpcClient, entry)
		case 'message-send':
			await trpcClient.message.send.mutate({
				// The id fixed before the first attempt — what makes a resend the same
				// message rather than a second one.
				id: entry.id,
				operationId: entry.operationId,
				// The entry's own resolved target, widened at compose time.
				targetType: entry.targetType,
				targetOrganizationId: entry.targetOrganizationId,
				targetTeamId: entry.targetTeamId,
				targetAssetId: entry.targetAssetId,
				text: entry.text,
				replyToMessageId: entry.replyToMessageId,
				// Uploaded by the lane under the same ids; Minus those with no room.
				attachmentIds: entry.attachments && sendableAttachmentIds(entry.attachments),
				...{ location: entry.location, mentions: entry.mentions },
				// The compose-time position (epoch ms), omitted when legacy or in Pause.
				lat: entry.lat,
				lon: entry.lon,
				capturedAt: entry.capturedAt !== undefined ? new Date(entry.capturedAt) : undefined,
				// A duration, so a wrong phone clock skews nothing; the server dates the writing.
				heldForMs: Date.now() - entry.createdAt,
			})
			return
	}
}
