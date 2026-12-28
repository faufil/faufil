import type { AssetStatusCode } from '@faufil/domain'

// "Envoyer ma position maintenant" while the Moyen is paused.
//
// The press means "I want the PC to see me, now". At first that send was dropped
// silently server-side; now the app doesn't even transmit, so the button is dead
// for as long as the pause lasts. Failing politely is the wrong answer — the right one
// is to offer the single action that makes the send possible: leaving the pause.
//
// The ordering used to be pinned here as `resumeThenSend` (resume, then only on success
// send): removed by the outbox, which replaced the resume mutation itself with
// `outbox.submit` — offline that no longer *rejects* (the old failure case this function
// existed to catch), it *queues*, and a queued resume is a third outcome `resumeThenSend`'s
// two-outcome shape had no room for. AssetScreen now sequences resume-then-send inline
// against `submit`'s three outcomes (sent/queued/gave-up) instead. The two lookups below
// are unaffected — still pure, still what the confirmation sheet names.

export interface StatusOption {
	id: string
	code: AssetStatusCode | null
	// Null means "not customized"; the caller resolves the per-locale
	// default from `code`. A non-null label is the Organization's own word and wins.
	label: string | null
}

// The status a resume targets. Always `available` (leaving a pause is an
// explicit re-declaration, never a restore of whatever came before), resolved from the
// Operation's own referential rather than assumed to exist.
//
// Generic over any shape carrying at least `code`: `useOperationDeparture`'s own
// "Reprendre le suivi" (its `statuses` come from `lib/leave-operation.ts`'s lighter
// `StatusRow`, id + code only, no `label`) shares this same lookup rather than
// duplicating it, since only `code` is ever read here.
export function findResumeStatus<T extends { code: AssetStatusCode | null }>(
	statuses: ReadonlyArray<T> | undefined,
): T | null {
	return statuses?.find((status) => status.code === 'available') ?? null
}

export function findStatusById(
	statuses: ReadonlyArray<StatusOption> | undefined,
	statusId: string | null | undefined,
): StatusOption | null {
	if (!statusId) return null
	return statuses?.find((status) => status.id === statusId) ?? null
}
