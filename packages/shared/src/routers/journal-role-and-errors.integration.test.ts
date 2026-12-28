import { db, eq, instanceManagers, operationMembers, pool, users } from '@faufil/db'
import { TRPCError } from '@trpc/server'
import { afterAll, describe, expect, it } from 'vitest'

import { writeSystemEvent } from '../system-journal'
import {
	addOrganizationMember,
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultPoiTypeId,
	defaultZoneTypeId,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'
import { trpcErrorFormatter } from '../trpc-error-formatter'

afterAll(async () => {
	await pool.end()
})

async function journalEntry(
	ctx: Parameters<typeof createCaller>[0],
	operationId: string,
	code: string,
) {
	return waitFor(async () => {
		const entries = await createCaller(ctx).logEntry.list({ operationId })
		return entries.find((row) => row.code === code)
	})
}

// What the HTTP response carries (the formatter only runs there).
function wireShape(error: TRPCError) {
	const shape = {
		message: error.message,
		code: -32009,
		data: { code: error.code, httpStatus: 409 },
	}
	// biome-ignore lint/suspicious/noExplicitAny: the formatter's full option bag isn't needed here
	return trpcErrorFormatter({ shape, error } as any)
}

describe('role changes reach the Journal', () => {
	it('updateRole writes who, before and after, in the Journal', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Role Journal Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const { userId: memberId } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: memberId,
			organizationId: org.id,
			role: 'OBSERVER',
		})

		await createCaller(adminCtx).operationMember.updateRole({
			operationId: operation.id,
			userId: memberId,
			role: 'EDITOR',
		})

		const entry = await journalEntry(adminCtx, operation.id, 'OPERATION_MEMBER_ROLE_CHANGED')
		expect(entry.content).toContain('Observateur → Éditeur.')
		expect(entry.level).toBe('2')
	})

	it('selfPromote says the person came back on their own', async () => {
		const { ctx: ownerCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ownerCtx)
		const operation = await createCaller(ownerCtx).operation.create({
			name: 'Self Promote Journal Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const { userId: orgAdminId, ctx: orgAdminCtx } = await signUpAndAuthenticate()
		await addOrganizationMember(org.betterAuthOrganizationId, orgAdminId, 'ADMIN')

		await createCaller(orgAdminCtx).operationMember.selfPromote({
			operationId: operation.id,
			organizationId: org.id,
			role: 'ADMIN',
		})

		const entry = await journalEntry(ownerCtx, operation.id, 'OPERATION_MEMBER_ROLE_CHANGED')
		expect(entry.content).toMatch(/: Admin, entré seul\.$/)
		expect(entry.authorId).toBe(orgAdminId)
	})
})

describe('position.setManualPosition is signed in the Journal', () => {
	it('writes the Moyen and its author', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)

		await createCaller(ctx).position.setManualPosition({
			operationId: operation.id,
			assetId: asset.id,
			lat: 48.1,
			lon: 2.1,
		})

		const entry = await journalEntry(ctx, operation.id, 'ASSET_POSITION_SET')
		expect(entry.targetId).toBe(asset.id)
		expect(entry.authorId).toBe(userId)
	})
})

describe('a type still in use is a CONFLICT without SQL', () => {
	async function expectTypeInUse(promise: Promise<unknown>, kind: string) {
		const error = await promise.then(
			() => {
				throw new Error('expected a refusal')
			},
			(caught: unknown) => caught,
		)
		expect(error).toBeInstanceOf(TRPCError)
		const trpcError = error as TRPCError
		expect(trpcError.code).toBe('CONFLICT')
		expect(trpcError.message).not.toMatch(/select|delete|insert|from "|violates/i)
		const wire = wireShape(trpcError)
		expect(wire.message).not.toMatch(/select|delete|insert|from "|violates/i)
		expect((wire.data as { typeInUse?: unknown }).typeInUse).toEqual({ kind, count: 1 })
	}

	it('refuses to delete a POI, Zone or Asset type that is used', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const poiTypeId = await defaultPoiTypeId(ctx, operation.id)
		await caller.poi.create({
			operationId: operation.id,
			name: 'PC',
			poiTypeId,
			lat: 48.85,
			lon: 2.35,
		})
		const zoneTypeId = await defaultZoneTypeId(ctx, operation.id)
		await caller.zone.create({
			operationId: operation.id,
			name: 'Zone',
			type: 'information',
			zoneTypeId,
			geometry: {
				type: 'Polygon',
				coordinates: [
					[
						[2.35, 48.85],
						[2.36, 48.85],
						[2.36, 48.86],
						[2.35, 48.85],
					],
				],
			},
		})

		await expectTypeInUse(caller.poiType.delete({ id: poiTypeId }), 'poi')
		await expectTypeInUse(caller.zoneType.delete({ id: zoneTypeId }), 'zone')
		await expectTypeInUse(caller.assetType.delete({ id: asset.assetTypeId }), 'asset')
	})
})

describe('organization.create with a tag already taken', () => {
	it('is a CONFLICT TAG_TAKEN', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const tag = `TT-${crypto.randomUUID()}`
		await createCaller(ctx).organization.create({ name: 'First', tag })
		await expect(
			createCaller(ctx).organization.create({ name: 'Second', tag }),
		).rejects.toMatchObject({ code: 'CONFLICT', message: 'TAG_TAKEN' })
	})
})

describe('instanceAdmin.listRecentActions excludeCodes', () => {
	it('drops the listed codes, keeps the rest; without it nothing changes', async () => {
		const { userId: managerId, ctx: managerCtx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId: managerId })
		const org = await createOrganizationAs(managerCtx)
		const { operation } = await createOperationWithAssetAs(managerCtx, org.id)
		const marker = `exclude-${crypto.randomUUID()}`
		for (const code of ['OPERATION_PC_SESSION_STARTED', 'ASSET_UPDATED'] as const) {
			await writeSystemEvent({
				operationId: operation.id,
				actorId: managerId,
				code,
				description: `${marker} ${code}`,
				visibility: 'OPERATION',
			})
		}
		await createCaller(managerCtx).logEntry.create({
			operationId: operation.id,
			content: `${marker} manual`,
			visibility: 'OPERATION',
		})

		const caller = createCaller(managerCtx).instanceAdmin
		const all = await caller.listRecentActions({ filter: { q: marker }, limit: 50 })
		expect(all.rows).toHaveLength(3)
		const filtered = await caller.listRecentActions({
			filter: { q: marker },
			excludeCodes: ['OPERATION_PC_SESSION_STARTED'],
			limit: 50,
		})
		expect(filtered.rows.map((row) => row.code ?? 'manual').sort()).toEqual([
			'ASSET_UPDATED',
			'manual',
		])
	})
})

describe('technical addresses of new non-human accounts', () => {
	it('a new public link account is public-link-<id>@faufil.invalid', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const operation = await createCaller(ctx).operation.create({
			name: 'Public Link Address Op',
			owningOrganizationId: org.id,
			type: 'TRAINING',
		})
		const link = await createCaller(ctx).operationPublicLink.create({
			operationId: operation.id,
			label: 'Address',
		})
		const [user] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, link.serviceUserId))
		expect(user?.email).toBe(`public-link-${link.id}@faufil.invalid`)
	})
})
