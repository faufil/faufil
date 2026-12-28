import {
	and,
	db,
	eq,
	instanceAuditLog,
	instanceManagers,
	logEntries,
	operationInvitations,
	operationJoinLinks,
	operations,
	organizationInvitations,
	organizations,
	pool,
} from '@faufil/db'
import { ORGANIZATION_BLOCKED } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	createParticipatingOrganizationAs,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// An Instance Manager blocks a TRIAL Organization after an abuse report.
const refused = { code: 'FORBIDDEN', message: ORGANIZATION_BLOCKED }

async function newInstanceManager() {
	const { ctx, userId } = await signUpAndAuthenticate()
	await db.insert(instanceManagers).values({ userId })
	return { userId, caller: createCaller(ctx) }
}

// A TRIAL Organization with an open Operation, its Admin placed on a Moyen, a pending
// invitation of each kind and a join link.
async function openTrialOrganization() {
	const { ctx, userId } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	await db.update(organizations).set({ tier: 'TRIAL' }).where(eq(organizations.id, org.id))
	const admin = createCaller(ctx)
	const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
	await admin.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
	await admin.operation.update({ id: operation.id, status: 'ACTIVE' })
	const invitation = await admin.operationInvitation.create({
		operationId: operation.id,
		email: `invitee-${crypto.randomUUID()}@example.test`,
		role: 'MEMBER',
		organizationId: org.id,
	})
	const orgInvitation = await admin.organizationInvitation.create({
		organizationId: org.id,
		email: `member-${crypto.randomUUID()}@example.test`,
		role: 'MEMBER',
	})
	const link = await admin.operationJoinLink.create({
		operationId: operation.id,
		role: 'MEMBER',
		organizationId: org.id,
		attachToOrganization: true,
	})
	return { org, admin, operation, invitation, orgInvitation, link }
}

const reason = 'Signalement : suivi d’une personne sans son accord.'

async function registreLines(organizationId: string, action: string) {
	return db
		.select()
		.from(instanceAuditLog)
		.where(and(eq(instanceAuditLog.action, action), eq(instanceAuditLog.targetId, organizationId)))
}

describe('instanceAdmin.blockOrganization', () => {
	it('closes the open Operation, cancels invitations and links, writes the Registre', async () => {
		const s = await openTrialOrganization()
		const manager = await newInstanceManager()

		const warnings = await manager.caller.instanceAdmin.getOrganizationBlockWarnings({
			organizationId: s.org.id,
		})
		expect(warnings).toEqual({ openOperations: 1, soloOutings: 0, alerts: 0 })

		await manager.caller.instanceAdmin.blockOrganization({ organizationId: s.org.id, reason })

		const [operation] = await db.select().from(operations).where(eq(operations.id, s.operation.id))
		expect(operation?.status).toBe('CLOSED')
		expect(operation?.closedAt).not.toBeNull()
		// The Journal line is written in the background, as for a closure by hand.
		const closure = await waitFor(async () => {
			const [row] = await db
				.select({ content: logEntries.content })
				.from(logEntries)
				.where(
					and(
						eq(logEntries.operationId, s.operation.id),
						eq(logEntries.content, 'Statut : Ouverte → Clôturée (Organisation bloquée).'),
					),
				)
			return row
		})
		expect(closure).toBeDefined()

		const [invitation] = await db
			.select({ status: operationInvitations.status })
			.from(operationInvitations)
			.where(eq(operationInvitations.id, s.invitation.id))
		expect(invitation?.status).toBe('CANCELLED')
		const [orgInvitation] = await db
			.select({ status: organizationInvitations.status })
			.from(organizationInvitations)
			.where(eq(organizationInvitations.id, s.orgInvitation.id))
		expect(orgInvitation?.status).toBe('CANCELLED')
		const [link] = await db
			.select({ revokedAt: operationJoinLinks.revokedAt })
			.from(operationJoinLinks)
			.where(eq(operationJoinLinks.id, s.link.id))
		expect(link?.revokedAt).not.toBeNull()

		const [line] = await registreLines(s.org.id, 'organization.blocked')
		expect(line?.actorUserId).toBe(manager.userId)
		expect(line?.description).toContain(reason)

		// Members read on, see that it is blocked, never why.
		const seen = await s.admin.organization.get({ id: s.org.id })
		expect(seen?.blockedAt).not.toBeNull()
		expect(JSON.stringify(seen)).not.toContain(reason)
		expect(await s.admin.operation.get({ id: s.operation.id })).not.toBeNull()
	})

	it('refuses a position, create, open, invite and join; unblocking gives them back', async () => {
		const s = await openTrialOrganization()
		// A PREPARING Operation from before the block, made while the Organization was not at
		// the TRIAL Palier (one Operation at a time there).
		await db.update(organizations).set({ tier: 'FREE' }).where(eq(organizations.id, s.org.id))
		const preparing = await s.admin.operation.create({
			name: 'Préparation',
			owningOrganizationId: s.org.id,
			type: 'REAL',
		})
		await db.update(organizations).set({ tier: 'TRIAL' }).where(eq(organizations.id, s.org.id))
		const manager = await newInstanceManager()
		await manager.caller.instanceAdmin.blockOrganization({ organizationId: s.org.id, reason })

		await expect(
			s.admin.position.report({
				operationId: s.operation.id,
				lat: 48.85,
				lon: 2.35,
				accuracy: 10,
				capturedAt: new Date(),
			}),
		).rejects.toMatchObject({ message: 'OPERATION_CLOSED' })
		const create = () =>
			s.admin.operation.create({ name: 'Autre', owningOrganizationId: s.org.id, type: 'REAL' })
		await expect(create()).rejects.toMatchObject(refused)
		await expect(
			s.admin.operation.update({ id: preparing.id, status: 'ACTIVE' }),
		).rejects.toMatchObject(refused)
		await expect(
			s.admin.organizationInvitation.create({
				organizationId: s.org.id,
				email: `late-${crypto.randomUUID()}@example.test`,
				role: 'MEMBER',
			}),
		).rejects.toMatchObject(refused)
		await expect(
			s.admin.operationInvitation.create({
				operationId: preparing.id,
				email: `late-${crypto.randomUUID()}@example.test`,
				role: 'MEMBER',
				organizationId: s.org.id,
			}),
		).rejects.toMatchObject(refused)
		await expect(
			s.admin.operationJoinLink.create({
				operationId: preparing.id,
				role: 'MEMBER',
				organizationId: s.org.id,
				attachToOrganization: true,
			}),
		).rejects.toMatchObject(refused)
		const { ctx: joinerCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(joinerCtx).operationJoinLink.join({ id: s.link.id }),
		).rejects.toThrow()

		await manager.caller.instanceAdmin.unblockOrganization({
			organizationId: s.org.id,
			reason: 'Signalement levé.',
		})
		expect(await registreLines(s.org.id, 'organization.unblocked')).toHaveLength(1)
		await s.admin.operation.update({ id: preparing.id, status: 'ACTIVE' })
		const link = await s.admin.operationJoinLink.create({
			operationId: preparing.id,
			role: 'MEMBER',
			organizationId: s.org.id,
			attachToOrganization: true,
		})
		await createCaller(joinerCtx).operationJoinLink.join({ id: link.id })
		// The Operation closed by the block stays closed, like any trial Operation.
		await expect(
			s.admin.operation.update({ id: s.operation.id, status: 'ACTIVE' }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('refuses an invitation or a join link into another Operation under a blocked Organization', async () => {
		const host = await signUpAndAuthenticate()
		const hostOrg = await createOrganizationAs(host.ctx)
		const hostAdmin = createCaller(host.ctx)
		const operation = await hostAdmin.operation.create({
			name: 'Opération hôte',
			owningOrganizationId: hostOrg.id,
			type: 'REAL',
		})
		const guest = await createParticipatingOrganizationAs(host.ctx, operation.id)
		await db.update(organizations).set({ tier: 'TRIAL' }).where(eq(organizations.id, guest.id))
		const manager = await newInstanceManager()
		await manager.caller.instanceAdmin.blockOrganization({ organizationId: guest.id, reason })

		await expect(
			hostAdmin.operationInvitation.create({
				operationId: operation.id,
				email: `guest-${crypto.randomUUID()}@example.test`,
				role: 'MEMBER',
				organizationId: guest.id,
			}),
		).rejects.toMatchObject(refused)
		await expect(
			hostAdmin.operationJoinLink.create({
				operationId: operation.id,
				role: 'MEMBER',
				organizationId: guest.id,
				attachToOrganization: true,
			}),
		).rejects.toMatchObject(refused)
		// The host's own invitations are untouched.
		await hostAdmin.operationJoinLink.create({
			operationId: operation.id,
			role: 'MEMBER',
			organizationId: hostOrg.id,
			attachToOrganization: true,
		})
	})

	it('refuses a caller who is not an Instance Manager, and a FREE or PAID Organization', async () => {
		const s = await openTrialOrganization()
		await expect(
			s.admin.instanceAdmin.blockOrganization({ organizationId: s.org.id, reason }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		const manager = await newInstanceManager()
		for (const tier of ['FREE', 'PAID'] as const) {
			const { ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			await db.update(organizations).set({ tier }).where(eq(organizations.id, org.id))
			await expect(
				manager.caller.instanceAdmin.blockOrganization({ organizationId: org.id, reason }),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })
			const [row] = await db.select().from(organizations).where(eq(organizations.id, org.id))
			expect(row?.blockedAt).toBeNull()
		}
	})

	it('writes a single Registre line for two simultaneous blocks', async () => {
		const s = await openTrialOrganization()
		const manager = await newInstanceManager()
		const block = () =>
			manager.caller.instanceAdmin.blockOrganization({ organizationId: s.org.id, reason })
		await Promise.all([block(), block()])
		expect(await registreLines(s.org.id, 'organization.blocked')).toHaveLength(1)
	})

	it('keeps an Organization blocked after it moves to FREE, until it is unblocked', async () => {
		const s = await openTrialOrganization()
		const manager = await newInstanceManager()
		await manager.caller.instanceAdmin.blockOrganization({ organizationId: s.org.id, reason })
		await manager.caller.instanceAdmin.setOrganizationTier({
			organizationId: s.org.id,
			tier: 'FREE',
		})

		const create = () =>
			s.admin.operation.create({ name: 'Après', owningOrganizationId: s.org.id, type: 'REAL' })
		await expect(create()).rejects.toMatchObject(refused)
		const detail = await manager.caller.instanceAdmin.getOrganization({ organizationId: s.org.id })
		expect(detail?.blockedAt).not.toBeNull()

		await manager.caller.instanceAdmin.unblockOrganization({
			organizationId: s.org.id,
			reason: 'Passée en gratuit après échange.',
		})
		await create()
	})
})
