import { and, authMembers, db, eq, organizationAuditLog, organizations, pool } from '@faufil/db'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'

import {
	addOrganizationMember,
	anonymousCtx,
	createCaller,
	signUpAndAuthenticate,
} from '../testing/router-harness'
import type { Context } from '../trpc-context'

afterEach(() => {
	vi.unstubAllEnvs()
})

afterAll(async () => {
	await pool.end()
})

// Kept local rather than reusing the harness's own createOrganizationAs: several
// assertions below check the literal org name ('App Lock Test Org').
async function createOrganizationAs(ctx: Context) {
	const caller = createCaller(ctx)
	return caller.organization.create({ name: 'App Lock Test Org', tag: `AL-${crypto.randomUUID()}` })
}

describe('organization router — create (self-service creation is self-hosted-only)', () => {
	it('succeeds on a self-hosted instance', async () => {
		vi.stubEnv('FAUFIL_DEPLOYMENT_MODE', undefined) // default self-hosted
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		expect(org.name).toBe('App Lock Test Org')
	})

	it('is FORBIDDEN in cloud mode — creation there is provision:org CLI-only', async () => {
		vi.stubEnv('FAUFIL_DEPLOYMENT_MODE', 'cloud')
		const { ctx } = await signUpAndAuthenticate()
		await expect(createOrganizationAs(ctx)).rejects.toThrowError(/not available/i)
	})
})

describe('organization router — updateAppLockPolicy', () => {
	it('a newly created Organization starts with the app lock policy disabled (null)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)

		expect(org.appLockDelaySeconds).toBeNull()
	})

	it('an Organization Admin sets the app lock delay; an Editor/Member cannot (Admin-only write)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)

		const { ctx: editorCtx } = await signUpAndAuthenticate()
		await addOrganizationMember(
			org.betterAuthOrganizationId,
			editorCtx.session?.user.id ?? '',
			'EDITOR',
		)

		const { ctx: memberCtx } = await signUpAndAuthenticate()
		await addOrganizationMember(
			org.betterAuthOrganizationId,
			memberCtx.session?.user.id ?? '',
			'MEMBER',
		)

		await expect(
			createCaller(editorCtx).organization.updateAppLockPolicy({
				id: org.id,
				appLockDelaySeconds: 30,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		await expect(
			createCaller(memberCtx).organization.updateAppLockPolicy({
				id: org.id,
				appLockDelaySeconds: 30,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		const updated = await createCaller(adminCtx).organization.updateAppLockPolicy({
			id: org.id,
			appLockDelaySeconds: 30,
		})
		expect(updated.appLockDelaySeconds).toBe(30)

		const [row] = await db.select().from(organizations).where(eq(organizations.id, org.id))
		expect(row?.appLockDelaySeconds).toBe(30)
	})

	it('0 seconds (immediate re-lock) and null (disabled) both round-trip — 0 is not treated as falsy/absent', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)

		const immediate = await createCaller(adminCtx).organization.updateAppLockPolicy({
			id: org.id,
			appLockDelaySeconds: 0,
		})
		expect(immediate.appLockDelaySeconds).toBe(0)

		const disabled = await createCaller(adminCtx).organization.updateAppLockPolicy({
			id: org.id,
			appLockDelaySeconds: null,
		})
		expect(disabled.appLockDelaySeconds).toBeNull()
	})

	it('a policy change is journalized in organizationAuditLog with the old and new value', async () => {
		const { ctx: adminCtx, userId: adminUserId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)

		await createCaller(adminCtx).organization.updateAppLockPolicy({
			id: org.id,
			appLockDelaySeconds: 60,
		})

		const auditRows = await db
			.select()
			.from(organizationAuditLog)
			.where(
				and(
					eq(organizationAuditLog.organizationId, org.id),
					eq(organizationAuditLog.action, 'APP_LOCK_POLICY_UPDATED'),
				),
			)
		expect(auditRows).toHaveLength(1)
		expect(auditRows[0]?.actorUserId).toBe(adminUserId)
		expect(auditRows[0]?.description).toContain('60')
	})
})

describe('organization router', () => {
	it('creates an Organization for an authenticated user, who becomes its ADMIN', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)

		expect(org.name).toBe('App Lock Test Org')
		expect(org.tier).toBe('FREE')

		const caller = createCaller(ctx)
		const fetched = await caller.organization.get({ id: org.id })
		expect(fetched?.id).toBe(org.id)
	})

	it('rejects create without a session (UNAUTHORIZED)', async () => {
		const caller = createCaller(anonymousCtx)
		await expect(
			caller.organization.create({ name: 'Nope', tag: `NO-${crypto.randomUUID()}` }),
		).rejects.toMatchObject({
			code: 'UNAUTHORIZED',
		})
	})

	it('lets the creating ADMIN update the Organization', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)

		const caller = createCaller(ctx)
		const updated = await caller.organization.update({ id: org.id, name: 'Renamed Org' })
		expect(updated.name).toBe('Renamed Org')
	})

	it('update accepts an explicit null to clear logoUrl', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)

		const withLogo = await caller.organization.update({
			id: org.id,
			logoUrl: 'https://example.test/logo.png',
		})
		expect(withLogo.logoUrl).toBe('https://example.test/logo.png')

		const cleared = await caller.organization.update({ id: org.id, logoUrl: null })
		expect(cleared.logoUrl).toBeNull()
	})

	it('lets the creating ADMIN delete the Organization', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)

		await caller.organization.delete({ id: org.id })

		const fetched = await caller.organization.get({ id: org.id })
		expect(fetched).toBeNull()
	})

	// Delete tightened from EDITOR/ADMIN to ADMIN only, same narrower
	// line as updateAppLockPolicy/updateRetentionPolicy already draw.
	it('rejects delete from an Editor of the Organization (FORBIDDEN)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)

		const { ctx: editorCtx } = await signUpAndAuthenticate()
		await addOrganizationMember(
			org.betterAuthOrganizationId,
			editorCtx.session?.user.id ?? '',
			'EDITOR',
		)

		await expect(createCaller(editorCtx).organization.delete({ id: org.id })).rejects.toMatchObject(
			{
				code: 'FORBIDDEN',
			},
		)
	})

	it('rejects update from a plain MEMBER of the Organization (FORBIDDEN)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)

		const { userId: memberUserId, ctx: memberCtx } = await signUpAndAuthenticate()
		await db.insert(authMembers).values({
			id: crypto.randomUUID(),
			organizationId: org.betterAuthOrganizationId,
			userId: memberUserId,
			role: 'member',
			organizationRole: 'MEMBER',
			membershipStatus: 'ACTIVE',
			createdAt: new Date(),
		})

		const caller = createCaller(memberCtx)
		await expect(
			caller.organization.update({ id: org.id, name: 'Should Not Work' }),
		).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
	})

	it('rejects a write from a user who is not a member at all (FORBIDDEN)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const { ctx: strangerCtx } = await signUpAndAuthenticate()

		const caller = createCaller(strangerCtx)
		await expect(caller.organization.delete({ id: org.id })).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
	})

	it('list only returns Organizations the caller is an ACTIVE member of, with their role', async () => {
		const { ctx: aliceCtx } = await signUpAndAuthenticate()
		const aliceOrg = await createOrganizationAs(aliceCtx)
		const { ctx: bobCtx } = await signUpAndAuthenticate()
		const bobOrg = await createOrganizationAs(bobCtx)

		const aliceList = await createCaller(aliceCtx).organization.list()
		expect(aliceList.map((o) => o.id)).toEqual([aliceOrg.id])
		expect(aliceList[0]?.myRole).toBe('ADMIN')

		const bobList = await createCaller(bobCtx).organization.list()
		expect(bobList.map((o) => o.id)).toEqual([bobOrg.id])
	})

	it('get returns the fiche with the real role to a member, null to a non-member', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const { ctx: strangerCtx } = await signUpAndAuthenticate()

		const asAdmin = await createCaller(adminCtx).organization.get({ id: org.id })
		expect(asAdmin?.myRole).toBe('ADMIN')

		const asStranger = await createCaller(strangerCtx).organization.get({ id: org.id })
		expect(asStranger).toBeNull()
	})

	it('seeds a default Zone Type Template catalog on create, same as Asset/POI Types', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)

		const zoneTypeTemplates = await createCaller(ctx).zoneTypeTemplate.list({
			organizationId: org.id,
		})
		expect(zoneTypeTemplates.map((t) => t.name).sort()).toEqual(
			['Dangereuse', 'Information', 'Interdite'].sort(),
		)

		// Each Organization gets its own independent copy, not a shared reference.
		const { ctx: otherCtx } = await signUpAndAuthenticate()
		const otherOrg = await createOrganizationAs(otherCtx)
		const otherTemplates = await createCaller(otherCtx).zoneTypeTemplate.list({
			organizationId: otherOrg.id,
		})
		expect(otherTemplates.map((t) => t.id)).not.toEqual(zoneTypeTemplates.map((t) => t.id))
	})
})
