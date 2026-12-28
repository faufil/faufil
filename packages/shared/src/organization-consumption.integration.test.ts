// The Consommation page of an Organisation, against the real database.
import {
	assets,
	db,
	eq,
	messageAttachments,
	operationMembers,
	operationOrganizations,
	operationPublicLinks,
	operations,
	pool,
} from '@faufil/db'
import { generateId } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { organizationConsumption } from './organization-consumption'
import { organizationStorageUsage } from './storage-usage'
import {
	addOrganizationMember,
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultPoiTypeId,
	signUpAndAuthenticate,
} from './testing/router-harness'
import type { Context } from './trpc-context'

afterAll(async () => {
	await pool.end()
})

async function attach(
	operationId: string,
	mimeType: string,
	size: number,
	removed = false,
): Promise<void> {
	await db.insert(messageAttachments).values({
		id: generateId(),
		operationId,
		targetType: 'operation',
		mimeType,
		size,
		name: 'secret-name.webp',
		removedAt: removed ? new Date() : null,
	})
}

async function adminWithOrganization() {
	const { ctx, userId } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	return { ctx, userId, org }
}

async function operationOf(ctx: Context, organizationId: string) {
	return (await createOperationWithAssetAs(ctx, organizationId)).operation
}

describe('organization.consumption', () => {
	it('refuses an Editor, a Member and the Admin of another Organisation', async () => {
		const { ctx, org } = await adminWithOrganization()
		const caller = (c: Context) => createCaller(c).organization.consumption({ id: org.id })

		for (const role of ['EDITOR', 'MEMBER'] as const) {
			const other = await signUpAndAuthenticate()
			await addOrganizationMember(org.betterAuthOrganizationId, other.userId, role)
			await expect(caller(other.ctx)).rejects.toMatchObject({ code: 'FORBIDDEN' })
		}
		const stranger = await adminWithOrganization()
		await expect(caller(stranger.ctx)).rejects.toMatchObject({ code: 'FORBIDDEN' })

		await expect(caller(ctx)).resolves.toMatchObject({ operationCount: 0 })
	})

	it('an Organisation without Operation reads all zeros', async () => {
		const { ctx, org } = await adminWithOrganization()
		const consumption = await createCaller(ctx).organization.consumption({ id: org.id })
		expect(consumption).toMatchObject({
			operationCount: 0,
			peopleCount: 0,
			operations: [],
			totals: { totalBytes: 0, assets: 0, messages: 0, photos: 0 },
		})
	})

	it('counts each Operation, sorts the heaviest first, and the rows add up to the total', async () => {
		const { ctx, org } = await adminWithOrganization()
		const light = await operationOf(ctx, org.id)
		const heavy = await operationOf(ctx, org.id)
		const empty = await operationOf(ctx, org.id)
		// An exercise reads as one, so the table can show its badge.
		await db.update(operations).set({ type: 'TRAINING' }).where(eq(operations.id, empty.id))

		await attach(light.id, 'image/webp', 1000)
		await attach(heavy.id, 'image/webp', 5000)
		await attach(heavy.id, 'image/webp', 7000)
		await attach(heavy.id, 'application/pdf', 3000)
		await attach(heavy.id, 'image/webp', 999_999, true)

		const caller = createCaller(ctx)
		await caller.message.send({ operationId: heavy.id, targetType: 'operation', text: 'Tous' })
		await caller.poi.create({
			operationId: heavy.id,
			name: 'PMA',
			poiTypeId: await defaultPoiTypeId(ctx, heavy.id),
			lat: 48,
			lon: 2,
		})
		// An archived Moyen is not counted.
		const [archived] = await db
			.select({ id: assets.id })
			.from(assets)
			.where(eq(assets.operationId, light.id))
		await db
			.update(assets)
			.set({ archivedAt: new Date() })
			.where(eq(assets.id, archived?.id ?? ''))

		// A second person in two Operations: two participants, one person.
		const other = await signUpAndAuthenticate()
		for (const operationId of [light.id, heavy.id]) {
			await db.insert(operationMembers).values({
				id: generateId(),
				operationId,
				userId: other.userId,
				role: 'MEMBER',
			})
		}
		// The service account of a public link is not a participant.
		const service = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: generateId(),
			operationId: heavy.id,
			userId: service.userId,
			role: 'OBSERVER',
		})
		await db.insert(operationPublicLinks).values({
			id: generateId(),
			operationId: heavy.id,
			label: 'Mairie',
			secretHash: generateId(),
			serviceUserId: service.userId,
			operationType: 'REAL',
		})

		const consumption = await caller.organization.consumption({ id: org.id })

		expect(consumption.operations.map((row) => row.operationId)).toEqual([
			heavy.id,
			light.id,
			empty.id,
		])
		const [heavyRow, lightRow, emptyRow] = consumption.operations
		expect(heavyRow).toMatchObject({
			participants: 2,
			assets: 1,
			pois: 1,
			messages: 1,
			photos: 2,
			pdfs: 1,
			photosBytes: 12_000,
			pdfBytes: 3000,
			totalBytes: 15_000,
		})
		expect(lightRow).toMatchObject({ participants: 2, assets: 0, photos: 1, totalBytes: 1000 })
		expect(emptyRow).toMatchObject({
			type: 'TRAINING',
			participants: 1,
			photos: 0,
			pdfs: 0,
			totalBytes: 0,
		})
		expect(heavyRow?.type).toBe('REAL')
		expect(consumption.peopleCount).toBe(2)

		const sum = (key: 'totalBytes' | 'photosBytes' | 'assets' | 'messages' | 'photos') =>
			consumption.operations.reduce((total, row) => total + row[key], 0)
		for (const key of ['totalBytes', 'photosBytes', 'assets', 'messages', 'photos'] as const) {
			expect(consumption.totals[key]).toBe(sum(key))
		}
		expect(consumption.totals.totalBytes).toBe((await organizationStorageUsage(org.id)).totalBytes)
		// Numbers only: no file name, no person.
		expect(JSON.stringify(consumption)).not.toContain('secret-name')
		expect(JSON.stringify(consumption)).not.toContain(other.userId)
	})

	it('a shared Operation counts for its owner and not for the invited Organisation', async () => {
		const owner = await adminWithOrganization()
		const invited = await adminWithOrganization()
		const operation = await operationOf(owner.ctx, owner.org.id)
		await db.insert(operationOrganizations).values({
			id: generateId(),
			operationId: operation.id,
			organizationId: invited.org.id,
		})
		await attach(operation.id, 'image/webp', 4000)

		const ownerView = await createCaller(owner.ctx).organization.consumption({ id: owner.org.id })
		const invitedView = await createCaller(invited.ctx).organization.consumption({
			id: invited.org.id,
		})
		expect(ownerView.operations.map((row) => row.operationId)).toEqual([operation.id])
		expect(ownerView.totals.totalBytes).toBe(4000)
		expect(invitedView).toMatchObject({ operationCount: 0, totals: { totalBytes: 0 } })
	})

	it('runs the same number of statements for one Operation as for several', async () => {
		const statementsFor = async (operationCount: number) => {
			const { ctx, org } = await adminWithOrganization()
			for (let i = 0; i < operationCount; i++) await operationOf(ctx, org.id)
			let statements = 0
			const counting = new Proxy(db, {
				get(target, key, receiver) {
					if (key === 'execute' || key === 'select') {
						return (...args: unknown[]) => {
							statements += 1
							return (target[key] as (...a: unknown[]) => unknown).apply(target, args)
						}
					}
					return Reflect.get(target, key, receiver)
				},
			})
			const consumption = await organizationConsumption(org.id, counting)
			expect(consumption.operationCount).toBe(operationCount)
			return statements
		}
		expect(await statementsFor(4)).toBe(await statementsFor(1))
	})
})
