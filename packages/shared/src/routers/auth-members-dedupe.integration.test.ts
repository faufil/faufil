// `auth_members` lacked a UNIQUE (organization_id, user_id) constraint,
// so operationJoinLink.join and operationInvitation.accept's `onConflictDoNothing()`
// (each specifying no `target`, so it only ever conflicted on the never-colliding
// primary key) never actually deduplicated: joining the same Organization twice,
// through two different doors, added a second row instead of a no-op. That left
// `getOrgRole`/`organization.get`'s `myRole` reading an arbitrary, unordered row
// among the duplicates.
import { and, authMembers, db, eq, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { createCaller, createOrganizationAs, signUpAndAuthenticate } from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

describe('auth_members dedupe', () => {
	it('joining an Organization via a join link, then again via an invitation, leaves exactly one auth_members row with a deterministic role', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const create = (name: string) =>
			createCaller(adminCtx).operation.create({ name, owningOrganizationId: org.id, type: 'REAL' })
		const operation = await create('Dedupe Org Membership Op')
		// Door 2 invites to another Operation: one the joiner is already in refuses it.
		const second = await create('Dedupe Second Op')

		const { ctx: joinerCtx, userId: joinerId } = await signUpAndAuthenticate()
		const joinerEmail = joinerCtx.session?.user.email
		if (!joinerEmail) throw new Error('joiner has no email')

		// Door 1: the join link, attachToOrganization asked for. Both join and
		// operationInvitation.accept hardcode a fresh row's organizationRole to
		// 'MEMBER' (never the link's Operation role), so a role promotion, done
		// below, is the only way to make a stray duplicate diverge from the row an
		// admin deliberately changed.
		const link = await createCaller(adminCtx).operationJoinLink.create({
			operationId: operation.id,
			role: 'MEMBER',
			organizationId: org.id,
			attachToOrganization: true,
		})
		await createCaller(joinerCtx).operationJoinLink.join({ id: link.id })

		// The admin promotes the joiner to ADMIN on the Organization — this is
		// the "suspension ou rétrogradation" side of the problem (an explicit
		// admin action recorded on the member's row).
		await createCaller(adminCtx).organizationMember.updateRole({
			organizationId: org.id,
			userId: joinerId,
			role: 'ADMIN',
		})

		// Door 2: an Operation Invitation to the same Organization, attaching too.
		// Before the fix, this inserted a second auth_members row (back to MEMBER/ACTIVE)
		// instead of no-op'ing, resetting the promotion above whenever `getOrgRole`
		// happened to read the new row instead of the promoted one.
		const invitation = await createCaller(adminCtx).operationInvitation.create({
			operationId: second.id,
			email: joinerEmail,
			role: 'EDITOR',
			organizationId: org.id,
			attachToOrganization: true,
		})
		await createCaller(joinerCtx).operationInvitation.accept({ id: invitation.id })

		const memberRows = await db
			.select()
			.from(authMembers)
			.where(
				and(
					eq(authMembers.organizationId, org.betterAuthOrganizationId),
					eq(authMembers.userId, joinerId),
				),
			)
		expect(memberRows).toHaveLength(1)

		// Deterministic, and correct: the promotion survives — a stray duplicate
		// from the invitation's accept can no longer reset it back to MEMBER.
		expect(memberRows[0]?.organizationRole).toBe('ADMIN')
		const details = await createCaller(joinerCtx).organization.get({ id: org.id })
		expect(details?.myRole).toBe('ADMIN')
	})
})
