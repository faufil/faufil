import type { OperationRole } from '@faufil/domain'

// Mirrors the server's requireOperationEditScope, the Team/Asset write
// gate: an Admin of the Operation edits every Organization's Moyen, an Éditeur only their own
// Organization's, nobody else any. Operation-wide gestures (Dépêche, Sortie en solo) are not
// gated by it: see `canManageOperation` in ./authorization.
export function canEditOrganizationEntity(
	membership: { role: OperationRole; organizationId: string | null } | null | undefined,
	entityOrganizationId: string,
): boolean {
	if (membership?.role === 'ADMIN') return true
	return membership?.role === 'EDITOR' && membership.organizationId === entityOrganizationId
}
