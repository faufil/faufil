// What has to be true, and what has to happen, before a
// User row can go. The deletion itself is Better Auth's (`user.deleteUser`), and the
// *anonymization* is the schema's: every FK to `users` that carries shared
// operational history is `ON DELETE SET NULL`, so positions, assignments, chat
// messages, Broadcasts and Journal entries survive the delete and lose only the name.
// Nothing here re-implements that.
//
// What is left for this module is the part the database can't express: the last-Admin
// guard, then the writes of `account-deletion-writes.ts` (ending a live Assignment,
// renaming the temporary Moyens that carry the person's name).

import { and, eq } from 'drizzle-orm'

import { applyAccountDeletionWrites } from './account-deletion-writes'
import { db } from './db'
import { agents, authMembers, authOrganizations } from './schema'

export const LAST_ADMIN_ERROR_CODE = 'LAST_ADMIN'

export interface BlockingOrganization {
	organizationId: string
	name: string
}

// One `auth_members` row, reduced to what the rule actually reads.
export interface MembershipRow {
	organizationId: string
	organizationName: string
	userId: string
	organizationRole: string
	membershipStatus: string
	// The user has a row in `agents`. An Agent never satisfies the Admin rule.
	isAgent: boolean
}

// The rule, as a pure function over the rows so it can be
// exercised without a database.
//
// An Organization blocks the deletion when the leaving User is its **only ACTIVE
// ADMIN** *and* other ACTIVE members remain: removing them would strand an
// Organization nobody can administer. Being its sole member is explicitly fine — the
// Organization is left as an empty shell for operator cleanup rather than holding the
// account hostage.
//
// "Other members" means other **ACTIVE `auth_members`** only. Pending invitations do
// not count (they may never be accepted) and neither do non-ACTIVE memberships, which
// is a consequence accepted on purpose: a sole Admin whose only company is
// unaccepted invitations is treated as a sole member, and may leave.
//
// Only a **human** ACTIVE ADMIN satisfies the rule. An Agent (disabled or not)
// still counts among the "other members" that make the guard apply, but never as the
// Admin who stays: a lone human Admin cannot leave an Organization to an Agent.
//
// The role read is `organizationRole` — Faufil's own column — never Better
// Auth's built-in `role`, which this project leaves unused and which holds `'owner'`
// for whoever created the Organization.
export function findBlockingOrganizations(
	memberships: MembershipRow[],
	leavingUserId: string,
): BlockingOrganization[] {
	const byOrganization = new Map<string, MembershipRow[]>()
	for (const row of memberships) {
		if (row.membershipStatus !== 'ACTIVE') continue
		const rows = byOrganization.get(row.organizationId) ?? []
		rows.push(row)
		byOrganization.set(row.organizationId, rows)
	}

	const blocking: BlockingOrganization[] = []
	for (const [organizationId, rows] of byOrganization) {
		const leaving = rows.find((row) => row.userId === leavingUserId)
		if (!leaving || leaving.isAgent || leaving.organizationRole !== 'ADMIN') continue

		const others = rows.filter((row) => row.userId !== leavingUserId)
		if (others.length === 0) continue
		const otherAdmins = others.filter((row) => !row.isAgent && row.organizationRole === 'ADMIN')
		if (otherAdmins.length > 0) continue

		blocking.push({ organizationId, name: leaving.organizationName })
	}
	return blocking
}

// Thrown out of the `beforeDelete` hook; `apps/api` maps it onto the tRPC error the
// two UIs read to name the Organizations in their message.
export class LastAdminError extends Error {
	readonly code = LAST_ADMIN_ERROR_CODE
	readonly organizations: BlockingOrganization[]

	constructor(organizations: BlockingOrganization[]) {
		super(
			`Cannot delete this account: it is the only Admin of ${organizations
				.map((organization) => organization.name)
				.join(', ')}.`,
		)
		this.name = 'LastAdminError'
		this.organizations = organizations
	}
}

async function loadMemberships(userId: string): Promise<MembershipRow[]> {
	// Every membership row of every Organization the caller belongs to, including
	// other members' rows: the rule needs to know who *else* is in there.
	const callerOrganizations = await db
		.select({ organizationId: authMembers.organizationId })
		.from(authMembers)
		.where(and(eq(authMembers.userId, userId), eq(authMembers.membershipStatus, 'ACTIVE')))
	if (callerOrganizations.length === 0) return []

	const organizationIds = new Set(callerOrganizations.map((row) => row.organizationId))
	const rows = await db
		.select({
			organizationId: authMembers.organizationId,
			organizationName: authOrganizations.name,
			userId: authMembers.userId,
			organizationRole: authMembers.organizationRole,
			membershipStatus: authMembers.membershipStatus,
			agentUserId: agents.userId,
		})
		.from(authMembers)
		.innerJoin(authOrganizations, eq(authOrganizations.id, authMembers.organizationId))
		.leftJoin(agents, eq(agents.userId, authMembers.userId))
	return rows
		.filter((row) => organizationIds.has(row.organizationId))
		.map(({ agentUserId, ...row }) => ({ ...row, isAgent: agentUserId !== null }))
}

export async function assertDeletableAccount(userId: string): Promise<void> {
	const blocking = findBlockingOrganizations(await loadMemberships(userId), userId)
	if (blocking.length > 0) throw new LastAdminError(blocking)
}

// The whole pre-delete sequence, in this order: guard first — it must
// refuse *before* anything has been mutated — then the writes, in one transaction.
// The rest of the anonymization needs no step here: the FKs do it when the row goes.
export async function prepareAccountDeletion(userId: string): Promise<void> {
	await assertDeletableAccount(userId)
	await applyAccountDeletionWrites(userId)
}
