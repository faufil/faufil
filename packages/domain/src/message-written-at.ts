// When a Message was written, from how long the phone held it.
// The phone sends a duration, never a clock time: a phone clock an hour off would
// otherwise move the writing by an hour. The server subtracts it from its own clock.
//
// Null when the duration is missing (an older App Terrain, the App Coordination) or
// negative, or when the writing would predate the Operation: none of these says
// anything trustworthy about when the text was typed.
export function resolveWrittenAt(
	receivedAt: Date,
	heldForMs: number | undefined,
	operationCreatedAt: Date,
): Date | null {
	if (heldForMs === undefined || !Number.isFinite(heldForMs) || heldForMs < 0) return null
	const writtenAtMs = receivedAt.getTime() - heldForMs
	return writtenAtMs < operationCreatedAt.getTime() ? null : new Date(writtenAtMs)
}
