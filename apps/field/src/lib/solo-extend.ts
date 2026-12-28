import type { OutboxEntry, OutboxEntryBase } from './poi-outbox'

// « Prolonger » a running Sortie (`soloOuting.extend`), through the
// outbox. `fromPlannedEndAt` is the end the extension starts from: the server applies it to
// that end only, so a resend changes nothing and a second extension queued behind the first
// starts from the end the first one gives.
export interface SoloExtendEntry extends OutboxEntryBase {
	kind: 'solo-extend'
	soloOutingId: string
	fromPlannedEndAt: number
	durationMinutes: number
}

export const EXTEND_DURATIONS = [30, 60, 120, 240] as const

const MINUTE_MS = 60_000

function extensionsOf(entries: readonly OutboxEntry[], outingId: string | null) {
	return entries.filter(
		(entry): entry is SoloExtendEntry =>
			entry.kind === 'solo-extend' && entry.soloOutingId === outingId,
	)
}

// The end the waiting extensions lead to, or null when none waits.
export function pendingExtensionEnd(
	entries: readonly OutboxEntry[],
	outingId: string | null,
): Date | null {
	const waiting = extensionsOf(entries, outingId).filter((entry) => entry.status !== 'failed')
	const last = waiting.sort((a, b) => a.createdAt - b.createdAt).at(-1)
	return last ? new Date(last.fromPlannedEndAt + last.durationMinutes * MINUTE_MS) : null
}

export function refusedExtensionIds(
	entries: readonly OutboxEntry[],
	outingId: string | null,
): string[] {
	return extensionsOf(entries, outingId)
		.filter((entry) => entry.status === 'failed')
		.map((entry) => entry.id)
}
