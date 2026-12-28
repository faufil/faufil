// The space each Organisation uses, as the Instance Manager reads it: in the directory
// and on the fiche, against the real database.
import { db, eq, instanceManagers, messageAttachments, organizations, pool } from '@faufil/db'
import { TRIAL_MAX_STORAGE_BYTES, generateId } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { listOrganizationAdoption } from './instance-organization-adoption'
import { countPoolQueries } from './testing/count-pool-queries'
import {
	addOrganizationMember,
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from './testing/router-harness'
import type { Context } from './trpc-context'

afterAll(async () => {
	await pool.end()
})

async function attach(operationId: string, mimeType: string, size: number): Promise<void> {
	await db.insert(messageAttachments).values({
		id: generateId(),
		operationId,
		targetType: 'operation',
		mimeType,
		size,
		name: 'photo.webp',
	})
}

async function organizationStoring(ctx: Context, bytes: number[]) {
	const org = await createOrganizationAs(ctx)
	for (const size of bytes) {
		const { operation } = await createOperationWithAssetAs(ctx, org.id)
		await attach(operation.id, 'image/webp', size)
	}
	return org
}

async function manager() {
	const { userId, ctx } = await signUpAndAuthenticate()
	await db.insert(instanceManagers).values({ userId })
	return ctx
}

describe('instanceAdmin.getOrganizationConsumption', () => {
	it('is reserved to the Instance Manager, even for the Admin of that Organisation', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await organizationStoring(adminCtx, [1000])
		const member = await signUpAndAuthenticate()
		await addOrganizationMember(org.betterAuthOrganizationId, member.userId, 'MEMBER')
		const read = (c: Context) =>
			createCaller(c).instanceAdmin.getOrganizationConsumption({ organizationId: org.id })

		await expect(read(adminCtx)).rejects.toMatchObject({ code: 'FORBIDDEN' })
		await expect(read(member.ctx)).rejects.toMatchObject({ code: 'FORBIDDEN' })
		await expect(read(await manager())).resolves.toMatchObject({ operationCount: 1 })
	})
})

describe('the space in the Organisation directory', () => {
	it('shows the same total as the fiche and the Organisation’s own Consommation page', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await organizationStoring(adminCtx, [3000, 4500])
		await db.update(organizations).set({ tier: 'TRIAL' }).where(eq(organizations.id, org.id))
		const managerCaller = createCaller(await manager())

		const row = (await managerCaller.instanceAdmin.listOrganizationAdoption({ sort: 'storage' }))
			.filter((r) => r.id === org.id)
			.at(0)
		const fiche = await managerCaller.instanceAdmin.getOrganizationConsumption({
			organizationId: org.id,
		})
		const own = await createCaller(adminCtx).organization.consumption({ id: org.id })

		expect(row).toMatchObject({ storageBytes: 7500, storageLimitBytes: TRIAL_MAX_STORAGE_BYTES })
		expect(fiche.totals.totalBytes).toBe(7500)
		expect(own.totals.totalBytes).toBe(7500)
		expect(fiche.limitBytes).toBe(TRIAL_MAX_STORAGE_BYTES)
	})

	it('sorts the heaviest first, an Organisation without Operation at 0 with no limit', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const light = await organizationStoring(ctx, [10])
		const heavy = await organizationStoring(ctx, [2000, 3000])
		const empty = await createOrganizationAs(ctx)

		const rows = await listOrganizationAdoption({ sort: 'storage' })
		const position = (id: string) => rows.findIndex((r) => r.id === id)

		expect(rows[position(heavy.id)]?.storageBytes).toBe(5000)
		expect(position(heavy.id)).toBeLessThan(position(light.id))
		expect(position(light.id)).toBeLessThan(position(empty.id))
		expect(rows[position(empty.id)]).toMatchObject({ storageBytes: 0, storageLimitBytes: null })
		const sizes = rows.map((r) => r.storageBytes)
		expect(sizes).toEqual([...sizes].sort((a, b) => b - a))
	})

	it('runs the same number of queries whatever the number of Organisations', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const countQueries = () => countPoolQueries(() => listOrganizationAdoption({ sort: 'storage' }))

		// At least one Organisation, or an empty database stops at the first query (`return []`).
		await organizationStoring(ctx, [50])
		const before = await countQueries()
		await organizationStoring(ctx, [100, 200])
		await organizationStoring(ctx, [300])
		await organizationStoring(ctx, [400])
		const after = await countQueries()

		expect(before).toBeGreaterThan(0)
		expect(after).toBe(before)
	})
})
