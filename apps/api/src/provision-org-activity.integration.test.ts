import { asc, db, eq, poiTypeTemplates, pool, users, zoneTypeTemplates } from '@faufil/db'
import { getActivity } from '@faufil/domain'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { orgInviteRateLimited } from './org-invite'
import { createInvite, post } from './org-invite-test-helpers'
import { ProvisionError, provisionOrg } from './provision-org'

// The Activity and language reach provisionOrganization from the provisioning
// CLI and from the creation invitation, and an unknown Activity is refused before any account.

afterAll(async () => {
	await pool.end()
})

const uniqueEmail = () => `activity-${crypto.randomUUID()}@example.test`
const uniqueTag = () => `AC${crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`

async function poiNames(organizationId: string): Promise<string[]> {
	const rows = await db
		.select({ name: poiTypeTemplates.name })
		.from(poiTypeTemplates)
		.where(eq(poiTypeTemplates.organizationId, organizationId))
		.orderBy(asc(poiTypeTemplates.position))
	return rows.map((row) => row.name)
}

describe('provision:org --activity --locale', () => {
	const base = {
		adminName: 'Jane Doe',
		name: 'Activity Org',
		tier: 'FREE' as const,
		resetRedirectTo: 'http://localhost:5173/reset-password',
	}

	it('copies the Types of the Activity in the chosen language', async () => {
		const result = await provisionOrg({
			...base,
			adminEmail: uniqueEmail(),
			tag: uniqueTag(),
			activity: 'wildfire',
			locale: 'en',
		})
		expect(await poiNames(result.organizationId)).toEqual(
			getActivity('wildfire').poiTypes.map((t) => t.name.en),
		)
		const zones = await db
			.select({ name: zoneTypeTemplates.name })
			.from(zoneTypeTemplates)
			.where(eq(zoneTypeTemplates.organizationId, result.organizationId))
		expect(zones).toHaveLength(getActivity('wildfire').zoneTypes.length)
	})

	it('refuses an unknown activity before creating the account', async () => {
		const email = uniqueEmail()
		await expect(
			provisionOrg({ ...base, adminEmail: email, tag: uniqueTag(), activity: 'knitting' }),
		).rejects.toBeInstanceOf(ProvisionError)
		expect(await db.select().from(users).where(eq(users.email, email))).toEqual([])
	})

	it('refuses an unknown locale before creating the account', async () => {
		const email = uniqueEmail()
		await expect(
			provisionOrg({ ...base, adminEmail: email, tag: uniqueTag(), locale: 'de' }),
		).rejects.toBeInstanceOf(ProvisionError)
		expect(await db.select().from(users).where(eq(users.email, email))).toEqual([])
	})
})

describe('POST /api/org-invite/:id/accept with an activity', () => {
	beforeEach(() => orgInviteRateLimited.reset())

	const body = (extra: Record<string, unknown>) => ({
		organizationName: 'Invite Activity Org',
		tag: uniqueTag(),
		adminName: 'Ada',
		password: 'correct-horse-battery-staple',
		...extra,
	})

	it('copies the Types of the Activity', async () => {
		const { invite } = await createInvite()
		const res = await post(invite.id, body({ activity: 'forestry', locale: 'fr' }))
		expect(res.status).toBe(200)
		const { organizationId } = (await res.json()) as { organizationId: string }
		expect(await poiNames(organizationId)).toEqual(
			getActivity('forestry').poiTypes.map((t) => t.name.fr),
		)
	})

	it('refuses an unknown activity before creating the account', async () => {
		const { invite, email } = await createInvite()
		const res = await post(invite.id, body({ activity: 'knitting' }))
		expect(res.status).toBe(400)
		expect(await db.select().from(users).where(eq(users.email, email))).toEqual([])
	})
})
