import type { AssetStatusCode } from '@faufil/domain'

// Whether to show the persistent "Indisponible" banner: true iff
// the user has an active Assignment (a Moyen) whose current status resolves to
// `unavailable`. Kept pure and separate from MainTabs (which has no test harness)
// so the gating is unit-testable: no assignment → no banner (no Moyen to be
// unavailable), and the banner clears the moment the status leaves `unavailable`.
export function isMoyenUnavailable(
	assignment: { assetStatusId: string } | null | undefined,
	statuses: ReadonlyArray<{ id: string; code: AssetStatusCode | null }> | undefined,
): boolean {
	if (!assignment) return false
	const code = statuses?.find((status) => status.id === assignment.assetStatusId)?.code
	return code === 'unavailable'
}
