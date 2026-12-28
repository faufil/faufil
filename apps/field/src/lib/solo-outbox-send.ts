import type { OutboxTrpcClient } from './outbox-send'
import type { SoloCheckInEntry, SoloEndEntry } from './poi-outbox'
import type { SoloExtendEntry } from './solo-extend'

// The Sortie en solo's writes, sent by the outbox's drain loop and fast path.
export async function sendSoloEntry(
	trpcClient: OutboxTrpcClient,
	entry: SoloCheckInEntry | SoloEndEntry | SoloExtendEntry,
): Promise<void> {
	switch (entry.kind) {
		case 'solo-check-in':
			await trpcClient.soloOuting.checkIn.mutate({
				id: entry.soloOutingId,
				// The entry's own id, fixed before the first attempt: a resend counts once.
				clientId: entry.id,
				capturedAt: new Date(entry.capturedAt),
			})
			return
		case 'solo-end':
			await trpcClient.soloOuting.end.mutate({ id: entry.soloOutingId })
			return
		// From the end it was asked on: a resend finds the end already moved.
		case 'solo-extend':
			await trpcClient.soloOuting.extend.mutate({
				id: entry.soloOutingId,
				fromPlannedEndAt: new Date(entry.fromPlannedEndAt),
				durationMinutes: entry.durationMinutes,
			})
			return
	}
}
