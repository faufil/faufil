// The server's `data.onlyAdmin` (only-admin.ts in @faufil/shared): the refusal to
// take the Admin role from the only Admin of an Operation or an Organization.
export type OnlyAdminScope = 'operation' | 'organization'

export function readOnlyAdminScope(error: unknown): OnlyAdminScope | null {
	const scope = (error as { data?: { onlyAdmin?: { scope?: unknown } } } | null)?.data?.onlyAdmin
		?.scope
	return scope === 'operation' || scope === 'organization' ? scope : null
}
