import { and, db, eq, operationMembers, operations } from '@faufil/db'

import { getOrgRole, requireOrgRole } from './authorization'
import type { Context } from './trpc-context'

// Ungraded membership floor for Organization-scale reads: any ACTIVE
// member, whatever the role (MEMBER/EDITOR/ADMIN). Same join as requireOrgRole,
// which is left untouched. Unknown Organization: NOT_FOUND; non-member or
// non-ACTIVE member: FORBIDDEN.
export async function requireOrgMembership(
	session: NonNullable<Context['session']>,
	organizationId: string,
): Promise<void> {
	await requireOrgRole(session, organizationId, ['MEMBER', 'EDITOR', 'ADMIN'])
}

// May the caller read an Organization's profile? An ACTIVE member of
// it, or a member (any role, Observer included) of an Operation it OWNS.
// An Operation it merely participates in does not count.
export async function canReadOrganization(
	session: NonNullable<Context['session']>,
	organizationId: string,
): Promise<boolean> {
	if ((await getOrgRole(session, organizationId)) !== null) return true
	const [row] = await db
		.select({ id: operationMembers.id })
		.from(operationMembers)
		.innerJoin(operations, eq(operations.id, operationMembers.operationId))
		.where(
			and(
				eq(operationMembers.userId, session.user.id),
				eq(operations.owningOrganizationId, organizationId),
			),
		)
		.limit(1)
	return row !== undefined
}
