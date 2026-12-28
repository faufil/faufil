import { db, eq, operationOrganizations, organizations, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'
import {
	anonymousCtx,
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// What the App Terrain shows before someone joins: who invites, and whether
// the Operation is a 24-hour trial.
async function setUp(linkHasOrganization: boolean) {
	const { ctx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const operation = await createCaller(ctx).operation.create({
		name: 'Join link details Op',
		owningOrganizationId: org.id,
		type: 'REAL',
	})
	const link = await createCaller(ctx).operationJoinLink.create({
		operationId: operation.id,
		// A link without an Organization can only carry the OBSERVER role.
		...(linkHasOrganization
			? { role: 'MEMBER' as const, organizationId: org.id }
			: { role: 'OBSERVER' as const }),
	})
	const logoUrl = 'https://cdn.example/owner-logo.png'
	await db.update(organizations).set({ logoUrl }).where(eq(organizations.id, org.id))
	const get = () => createCaller(anonymousCtx).operationJoinLink.get({ id: link.id })
	return { org, logoUrl, get }
}

describe('operationJoinLink.get, who invites', () => {
	it('is not a trial when the owning Organization is on another tier', async () => {
		const { get } = await setUp(true)
		expect((await get())?.trial).toBe(false)
	})

	it('is a trial when the owning Organization is on the TRIAL tier', async () => {
		const { org, get } = await setUp(true)
		await db.update(organizations).set({ tier: 'TRIAL' }).where(eq(organizations.id, org.id))
		expect((await get())?.trial).toBe(true)
	})

	it('gives the link Organization, and no owning Organization, when the link has one', async () => {
		const { org, logoUrl, get } = await setUp(true)
		expect(await get()).toMatchObject({
			organizationName: org.name,
			organizationLogoUrl: logoUrl,
			owningOrganizationName: null,
			owningOrganizationLogoUrl: null,
		})
	})

	it('gives the owning Organization when the link has none', async () => {
		const { org, logoUrl, get } = await setUp(false)
		expect(await get()).toMatchObject({
			organizationName: null,
			organizationLogoUrl: null,
			owningOrganizationName: org.name,
			owningOrganizationLogoUrl: logoUrl,
		})
	})

	it('gives no Organization and no trial once the Organization is deleted', async () => {
		const { org, get } = await setUp(true)
		await db
			.update(organizations)
			.set({ tier: 'TRIAL', deletedAt: new Date() })
			.where(eq(organizations.id, org.id))
		expect(await get()).toMatchObject({
			organizationName: null,
			organizationLogoUrl: null,
			owningOrganizationName: null,
			owningOrganizationLogoUrl: null,
			trial: false,
		})
	})

	it('falls back to the owning Organization once the link Organization is deleted', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const owner = await createOrganizationAs(ctx)
		const operation = await createCaller(ctx).operation.create({
			name: 'Join link deleted partner Op',
			owningOrganizationId: owner.id,
			type: 'REAL',
		})
		const { ctx: partnerCtx } = await signUpAndAuthenticate()
		const partner = await createOrganizationAs(partnerCtx)
		await db.insert(operationOrganizations).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			organizationId: partner.id,
		})
		const link = await createCaller(ctx).operationJoinLink.create({
			operationId: operation.id,
			role: 'MEMBER',
			organizationId: partner.id,
		})
		await db
			.update(organizations)
			.set({ deletedAt: new Date() })
			.where(eq(organizations.id, partner.id))

		const details = await createCaller(anonymousCtx).operationJoinLink.get({ id: link.id })
		expect(details).toMatchObject({ organizationName: null, owningOrganizationName: owner.name })
	})
})
