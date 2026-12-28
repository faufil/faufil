export { resolveWrittenAt } from './message-written-at'

// The gap from which a client shows when a Message was written, beside when it
// arrived. Below it, the arrival time says it all.
export const WRITTEN_AT_GAP_MS = 2 * 60 * 1000

// True when `writtenAt` exists and precedes the arrival by at least
// `WRITTEN_AT_GAP_MS`. The one rule both apps follow (bubble mention, tooltip, Journal).
export function isWrittenAtShown(
	receivedAt: Date | string,
	writtenAt: Date | string | null | undefined,
): boolean {
	if (!writtenAt) return false
	return new Date(receivedAt).getTime() - new Date(writtenAt).getTime() >= WRITTEN_AT_GAP_MS
}
