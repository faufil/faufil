// Basic authorization for this pass (scaffold ticket) — every write procedure
// requires an EDITOR or ADMIN Organization Role on the relevant organization.
// The fuller Operation Role / ownership matrix is a
// separate, later concern — not enforced here.
//
// Operation Role is added below — it now gates Team/Asset writes
// instead of Organization Role (see packages/shared/src/routers/team.ts and
// asset.ts), which keeps its job for Organization-level actions only.

import {
	and,
	authMembers,
	db,
	eq,
	findAgent,
	instanceManagers,
	operationMembers,
	operations,
	userFlags,
} from '@faufil/db'
import { AGENT_NOT_PERMITTED, type OperationRole, type OrganizationRole } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { findLiveOrganization } from './live-organization'
import type { Context } from './trpc-context'

export async function requireOrgRole(
	session: NonNullable<Context['session']>,
	organizationId: string,
	allowedRoles: OrganizationRole[],
): Promise<void> {
	const organization = await findLiveOrganization(organizationId)
	if (!organization) {
		throw new TRPCError({ code: 'NOT_FOUND', message: 'Organization not found' })
	}

	const [member] = await db
		.select()
		.from(authMembers)
		.where(
			and(
				eq(authMembers.organizationId, organization.betterAuthOrganizationId),
				eq(authMembers.userId, session.user.id),
			),
		)

	const role = member?.organizationRole as OrganizationRole | undefined
	if (!member || member.membershipStatus !== 'ACTIVE' || !role || !allowedRoles.includes(role)) {
		throw new TRPCError({ code: 'FORBIDDEN' })
	}
}

// Non-throwing counterpart to requireOrgRole — for callers that need to know
// *what* the caller's role is (e.g. to return it to the client for read/write
// gating in the UI) rather than enforce a minimum. Deliberately not
// implemented by delegating to/from requireOrgRole to avoid touching its
// already-tested NOT_FOUND-vs-FORBIDDEN behavior for other callers.
export async function getOrgRole(
	session: NonNullable<Context['session']>,
	organizationId: string,
): Promise<OrganizationRole | null> {
	const organization = await findLiveOrganization(organizationId)
	if (!organization) return null

	const [member] = await db
		.select()
		.from(authMembers)
		.where(
			and(
				eq(authMembers.organizationId, organization.betterAuthOrganizationId),
				eq(authMembers.userId, session.user.id),
			),
		)

	if (!member || member.membershipStatus !== 'ACTIVE') return null
	return (member.organizationRole as OrganizationRole) ?? null
}

// The read-scoping floor: every read/subscription that turns on a
// caller-supplied operationId must first confirm the caller actually belongs
// to that Operation, in ANY role, before touching the data. Promoted from a
// private helper of the same name in routers/position.ts (once
// applied only to `listRaw`) so every procedure taking an operationId
// shares one implementation instead of drifting per-router. Returns the
// membership row's role/organizationId so a caller that also needs one of
// those doesn't re-query it.
export interface OperationMembership {
	role: OperationRole
	organizationId: string | null
}

export async function requireOperationMembership(
	session: NonNullable<Context['session']>,
	operationId: string,
): Promise<OperationMembership> {
	const [member] = await db
		.select()
		.from(operationMembers)
		.where(
			and(
				eq(operationMembers.operationId, operationId),
				eq(operationMembers.userId, session.user.id),
			),
		)
	if (!member) throw new TRPCError({ code: 'FORBIDDEN' })
	return { role: member.role as OperationRole, organizationId: member.organizationId }
}

// Non-throwing lookup of the caller's Operation Role — mirrors getOrgRole's shape.
export async function getOperationRole(
	session: NonNullable<Context['session']>,
	operationId: string,
): Promise<OperationRole | null> {
	const [member] = await db
		.select()
		.from(operationMembers)
		.where(
			and(
				eq(operationMembers.operationId, operationId),
				eq(operationMembers.userId, session.user.id),
			),
		)

	return (member?.role as OperationRole) ?? null
}

// For Operation-level actions (update/delete the Operation itself) — ADMIN
// only. Éditeur's rights (§2.3.4) are specifically over Teams/Assets of their
// own organization, not the Operation's own name/status, which would affect
// the whole Operation regardless of organization.
export async function requireOperationRole(
	session: NonNullable<Context['session']>,
	operationId: string,
	allowedRoles: OperationRole[],
): Promise<void> {
	const role = await getOperationRole(session, operationId)
	if (!role || !allowedRoles.includes(role)) {
		throw new TRPCError({ code: 'FORBIDDEN' })
	}
}

// The gate for every fake-tracker provisioning action. Two
// conditions, both required: the Operation must be `TRAINING` (structurally forbids
// injecting fake data into a `REAL` Operation, even for an Instance Manager — there
// is no override), and the caller must be an Operation Admin/Editor (the same door as
// Moyen/POI provisioning). Returns the loaded Operation so callers that need its
// columns (e.g. `owningOrganizationId` for spawned Assets) don't re-query it.
export async function requireTrainingOperationEditScope(
	session: NonNullable<Context['session']>,
	operationId: string,
): Promise<typeof operations.$inferSelect> {
	const [operation] = await db.select().from(operations).where(eq(operations.id, operationId))
	if (!operation) throw new TRPCError({ code: 'NOT_FOUND' })
	// FORBIDDEN, not BAD_REQUEST: "you may not do this here", the same shape the
	// Role check below throws — a fake tracker on a REAL Operation is a permission
	// boundary, not a malformed request.
	if (operation.type !== 'TRAINING') {
		throw new TRPCError({
			code: 'FORBIDDEN',
			message: 'Fake trackers are only allowed on a TRAINING operation',
		})
	}
	await requireOperationRole(session, operationId, ['ADMIN', 'EDITOR'])
	return operation
}

// /7 — the gate for `operationPublicLink.create`. Same
// structural TRAINING-only guard as requireTrainingOperationEditScope above (a
// public link's periméter on a REAL Operation is not yet built —
// there is no override, not even for an Instance Manager, this is a permission
// boundary, not a malformed request), but the role floor is narrower: ADMIN only,
// never EDITOR. A link published on a public site has a different exposure than
// a QR code handed out on a poster (whose gate includes Éditeur), so
// `create`/`rotate`/`revoke`/`list` all go through this instead of
// requireCanManageOperationMember.
export async function requireTrainingOperationAdminScope(
	session: NonNullable<Context['session']>,
	operationId: string,
): Promise<typeof operations.$inferSelect> {
	const [operation] = await db.select().from(operations).where(eq(operations.id, operationId))
	if (!operation) throw new TRPCError({ code: 'NOT_FOUND' })
	// FORBIDDEN, not BAD_REQUEST: "you may not do this here", the same shape the
	// Role check below throws — a public link on a REAL Operation is a permission
	// boundary, not a malformed request.
	if (operation.type !== 'TRAINING') {
		throw new TRPCError({
			code: 'FORBIDDEN',
			message: 'Public links are only allowed on a TRAINING operation',
		})
	}
	await requireOperationRole(session, operationId, ['ADMIN'])
	return operation
}

// The Team/Asset write gate: Admin passes regardless of
// organization; Éditeur passes only if their own Operation Role's
// organizationId matches the entity's organization; anything else (Membre,
// Observateur, no membership at all) is FORBIDDEN.
export async function requireOperationEditScope(
	session: NonNullable<Context['session']>,
	operationId: string,
	entityOrganizationId: string,
): Promise<void> {
	const [member] = await db
		.select()
		.from(operationMembers)
		.where(
			and(
				eq(operationMembers.operationId, operationId),
				eq(operationMembers.userId, session.user.id),
			),
		)

	if (!member) throw new TRPCError({ code: 'FORBIDDEN' })
	if (member.role === 'ADMIN') return
	if (member.role === 'EDITOR' && member.organizationId === entityOrganizationId) return
	throw new TRPCError({ code: 'FORBIDDEN' })
}

// The Team/Asset *reorder* gate.
// `requireOperationEditScope` above checks a single entity's organization; a
// reorder's périmètre (every Team in an Operation, or every Asset of one Team/the
// "sans équipe" bucket) can span several participating Organizations' rows at
// once in a multi-org Operation, so there's no single `entityOrganizationId` to
// pass it. Same boundary, generalized: Admin passes regardless; Éditeur passes
// only if EVERY organizationId present in the périmètre is their own — one
// foreign row is enough to reject the whole mutation, same as create/update
// would reject a single foreign entity. `entityOrganizationIds` may be empty
// (an empty périmètre); `[].every(...)` is vacuously true, so an Éditeur still
// needs a real membership row to pass — this never weakens the "must be a
// member with EDITOR/ADMIN role" floor the old `requireOperationRole` call gave.
export async function requireOperationEditScopeForOrganizations(
	session: NonNullable<Context['session']>,
	operationId: string,
	entityOrganizationIds: string[],
): Promise<void> {
	const [member] = await db
		.select()
		.from(operationMembers)
		.where(
			and(
				eq(operationMembers.operationId, operationId),
				eq(operationMembers.userId, session.user.id),
			),
		)

	if (!member) throw new TRPCError({ code: 'FORBIDDEN' })
	if (member.role === 'ADMIN') return
	if (
		member.role === 'EDITOR' &&
		entityOrganizationIds.every((organizationId) => organizationId === member.organizationId)
	)
		return
	throw new TRPCError({ code: 'FORBIDDEN' })
}

// Non-throwing Instance Manager check — mirrors getOrgRole's shape, for
// callers that need to *know* whether the caller is an Instance Manager (e.g. a
// client route guard / conditional nav) rather than enforce it. Presence of an
// `instance_managers` row for the caller is the grant.
export async function isInstanceManager(
	session: NonNullable<Context['session']>,
): Promise<boolean> {
	const [manager] = await db
		.select()
		.from(instanceManagers)
		.where(eq(instanceManagers.userId, session.user.id))
	return Boolean(manager)
}

// Instance Manager guard — the platform-level role primitive, orthogonal
// to Organization Role and Operation Role: a User can be an Instance Manager
// while holding no Organization/Operation Role at all, and neither of the other
// two roles grants it implicitly. Presence of an `instance_managers` row for the
// caller *is* the grant; absence is FORBIDDEN, same NOT_FOUND-vs-FORBIDDEN-free
// shape as the role guards above (there is no per-resource lookup to 404 on — the
// role is global to the instance). Kept here beside requireOrgRole/
// requireOperationRole rather than duplicated per router, so every instance-admin
// procedure that needs it resolves to one implementation. Takes the session (not
// a bare userId) to match the other guards' call sites.
export async function requireInstanceManager(
	session: NonNullable<Context['session']>,
): Promise<void> {
	if (await isInstanceManager(session)) return
	// An Agent can never hold the role: its refusal is one the register records.
	const cause = (await findAgent(session.user.id)) ? { code: AGENT_NOT_PERMITTED } : undefined
	throw new TRPCError({ code: 'FORBIDDEN', cause })
}

// The `experimental` flag's one effective-value computation:
// stored flag OR Instance Manager, calculated at read time and never
// persisted, so revoking the role retires the view with no write to undo.
// Non-throwing like isInstanceManager — UI gating only, never a tRPC guard.
export async function isExperimental(session: NonNullable<Context['session']>): Promise<boolean> {
	if (await isInstanceManager(session)) return true
	const [flag] = await db.select().from(userFlags).where(eq(userFlags.userId, session.user.id))
	return flag?.experimental ?? false
}
