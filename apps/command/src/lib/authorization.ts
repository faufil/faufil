import type { OperationRole, OrganizationRole } from '@faufil/domain'

// Mirrors the server's `['EDITOR', 'ADMIN']` allow-list (packages/shared/src/routers/*)
// — single source of truth for gating write actions in the UI.
export function canManageOrg(role: OrganizationRole | null | undefined): boolean {
	return role === 'ADMIN' || role === 'EDITOR'
}

// Calques CRUD is Admin-only, narrower than canManageOrg's
// Admin-or-Editor: a calque's URL template is server-trusted input the
// browser fetches tile-by-tile directly, unlike a Type catalog's name/icon/
// color, which the other Org catalogs leave open to Éditeur too.
export function isOrgAdmin(role: OrganizationRole | null | undefined): boolean {
	return role === 'ADMIN'
}

// Admin-or-Editor on the Operation, whatever the entity's Organization. A Team/Asset
// write is narrower: see `canEditOrganizationEntity` in ./organization-edit-scope.
export function canManageOperation(role: OperationRole | null | undefined): boolean {
	return role === 'ADMIN' || role === 'EDITOR'
}

// Mirrors `packages/domain/src/message.ts`'s
// "OBSERVER writes nowhere": the single derivation every workspace panel's
// write affordance consumes to hide itself for an Observateur, instead of
// each panel re-testing `role === 'OBSERVER'` on its own account. Distinct
// from `canManageOperation` above (Admin/Editor-only actions, already false
// for MEMBER/ACTEUR too) — this flags the one role that must see *no* write
// affordance at all, including the ones MEMBER/ACTEUR are still allowed.
export function isReadOnlyRole(role: OperationRole | null | undefined): boolean {
	return role === 'OBSERVER'
}
