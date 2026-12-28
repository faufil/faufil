import {
	and,
	assets,
	assignments,
	db,
	eq,
	isNull,
	logEntries,
	operationMembers,
	pool,
} from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	nextEventOfType,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// « Créer mon moyen »: someone with no Moyen creates a temporary one and
// joins it, under the rules of the first Moyen.
describe('assignment.createMine', () => {
	type Role = 'MEMBER' | 'OBSERVER' | 'EDITOR' | 'ADMIN' | 'ACTEUR'

	async function addMember(operationId: string, organizationId: string | null, role: Role) {
		const member = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId,
			userId: member.userId,
			organizationId,
			role,
		})
		return member
	}

	async function setUp(role: Role = 'MEMBER', organization: 'own' | 'none' = 'own') {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset: existingAsset } = await createOperationWithAssetAs(ctx, org.id)
		const types = await createCaller(ctx).assetType.list({ operationId: operation.id })
		const bike = types.find((type) => type.profile !== 'pedestrian') ?? types[0]
		if (!bike) throw new Error('no asset type seeded')
		const caller = await addMember(operation.id, organization === 'own' ? org.id : null, role)
		return { ctx, org, operation, existingAsset, bike, userId: caller.userId, user: caller }
	}

	async function activeAssignments(operationId: string, userId: string) {
		return db
			.select()
			.from(assignments)
			.where(
				and(
					eq(assignments.operationId, operationId),
					eq(assignments.userId, userId),
					isNull(assignments.endedAt),
				),
			)
	}

	const temporaryAssets = (operationId: string) =>
		db
			.select()
			.from(assets)
			.where(and(eq(assets.operationId, operationId), eq(assets.temporary, true)))

	it('creates a temporary Moyen with the given name and Type, and assigns the caller to it', async () => {
		const { org, operation, bike, userId, user } = await setUp()

		const result = await createCaller(user.ctx).assignment.createMine({
			operationId: operation.id,
			name: '  VTT Camille ',
			assetTypeId: bike.id,
		})

		const [asset] = await db.select().from(assets).where(eq(assets.id, result.assetId))
		expect(asset).toMatchObject({
			name: 'VTT Camille',
			assetTypeId: bike.id,
			organizationId: org.id,
			temporary: true,
		})
		expect(await activeAssignments(operation.id, userId)).toEqual([
			expect.objectContaining({ assetId: result.assetId }),
		])
	})

	it("joins the Organization's only Team, and no Team when there are two", async () => {
		const { ctx, org, operation, bike, user } = await setUp()
		// The Operation starts with one Team for its owning Organization.
		const [team] = await createCaller(ctx).team.list({ operationId: operation.id })
		if (!team) throw new Error('no team seeded')
		const first = await createCaller(user.ctx).assignment.createMine({
			operationId: operation.id,
			name: 'Camille',
			assetTypeId: bike.id,
		})
		const [firstAsset] = await db.select().from(assets).where(eq(assets.id, first.assetId))
		expect(firstAsset?.teamId).toBe(team.id)

		await createCaller(ctx).team.create({
			name: 'Équipe B',
			operationId: operation.id,
			organizationId: org.id,
		})
		const other = await addMember(operation.id, org.id, 'MEMBER')
		const second = await createCaller(other.ctx).assignment.createMine({
			operationId: operation.id,
			name: 'Karim',
			assetTypeId: bike.id,
		})
		const [secondAsset] = await db.select().from(assets).where(eq(assets.id, second.assetId))
		expect(secondAsset?.teamId).toBeNull()
	})

	it('refuses an empty name (BAD_REQUEST)', async () => {
		const { operation, bike, user } = await setUp()
		await expect(
			createCaller(user.ctx).assignment.createMine({
				operationId: operation.id,
				name: '   ',
				assetTypeId: bike.id,
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		expect(await temporaryAssets(operation.id)).toHaveLength(0)
	})

	it('refuses a Type of another Operation (BAD_REQUEST)', async () => {
		const { ctx, org, operation, user } = await setUp()
		const { operation: otherOperation } = await createOperationWithAssetAs(ctx, org.id)
		const [foreignType] = await createCaller(ctx).assetType.list({
			operationId: otherOperation.id,
		})
		if (!foreignType) throw new Error('no asset type seeded')

		await expect(
			createCaller(user.ctx).assignment.createMine({
				operationId: operation.id,
				name: 'Camille',
				assetTypeId: foreignType.id,
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		expect(await temporaryAssets(operation.id)).toHaveLength(0)
	})

	it('refuses when « Changement de moyen en libre-service » is off', async () => {
		const { ctx, operation, bike, user } = await setUp()
		await createCaller(ctx).operation.update({
			id: operation.id,
			selfServiceAssetChangeEnabled: false,
		})
		await expect(
			createCaller(user.ctx).assignment.createMine({
				operationId: operation.id,
				name: 'Camille',
				assetTypeId: bike.id,
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
	})

	it('refuses an Observateur and a person outside the Operation (FORBIDDEN)', async () => {
		const { operation, bike, user } = await setUp('OBSERVER')
		const outsider = await signUpAndAuthenticate()
		for (const ctx of [user.ctx, outsider.ctx]) {
			await expect(
				createCaller(ctx).assignment.createMine({
					operationId: operation.id,
					name: 'Camille',
					assetTypeId: bike.id,
				}),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })
		}
		expect(await temporaryAssets(operation.id)).toHaveLength(0)
	})

	it('refuses a person with no Organization in the Operation (BAD_REQUEST)', async () => {
		const { operation, bike, user } = await setUp('MEMBER', 'none')
		await expect(
			createCaller(user.ctx).assignment.createMine({
				operationId: operation.id,
				name: 'Camille',
				assetTypeId: bike.id,
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		expect(await temporaryAssets(operation.id)).toHaveLength(0)
	})

	it('refuses a person who already has a Moyen (BAD_REQUEST)', async () => {
		const { ctx, operation, existingAsset, bike, userId, user } = await setUp()
		await createCaller(ctx).assignment.assign({
			operationId: operation.id,
			userId,
			assetId: existingAsset.id,
		})
		await expect(
			createCaller(user.ctx).assignment.createMine({
				operationId: operation.id,
				name: 'Camille',
				assetTypeId: bike.id,
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		expect(await activeAssignments(operation.id, userId)).toEqual([
			expect.objectContaining({ assetId: existingAsset.id }),
		])
	})

	it('refuses a closed Operation (BAD_REQUEST)', async () => {
		const { ctx, operation, bike, user } = await setUp()
		await createCaller(ctx).operation.update({ id: operation.id, status: 'CLOSED' })
		await expect(
			createCaller(user.ctx).assignment.createMine({
				operationId: operation.id,
				name: 'Camille',
				assetTypeId: bike.id,
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		expect(await temporaryAssets(operation.id)).toHaveLength(0)
	})

	it('creates a single Moyen from several simultaneous calls', async () => {
		const { operation, bike, userId, user } = await setUp()
		await Promise.allSettled(
			Array.from({ length: 6 }, () =>
				createCaller(user.ctx).assignment.createMine({
					operationId: operation.id,
					name: 'Camille',
					assetTypeId: bike.id,
				}),
			),
		)
		expect(await temporaryAssets(operation.id)).toHaveLength(1)
		expect(await activeAssignments(operation.id, userId)).toHaveLength(1)
	})

	it('allows an Acteur, an Éditeur and an Admin of the Operation', async () => {
		for (const role of ['ACTEUR', 'EDITOR', 'ADMIN'] as const) {
			const { operation, bike, user } = await setUp(role)
			const result = await createCaller(user.ctx).assignment.createMine({
				operationId: operation.id,
				name: 'Camille',
				assetTypeId: bike.id,
			})
			expect(result.endedAt).toBeNull()
		}
	})

	it('sends asset.created then assignment.changed, and writes both Journal entries', async () => {
		const { operation, bike, userId, user } = await setUp()
		const subscription = await createCaller(user.ctx).realtime.subscribe({
			operationId: operation.id,
		})
		const iterator = subscription[Symbol.asyncIterator]()
		const created = nextEventOfType(iterator, 'asset.created')

		const result = await createCaller(user.ctx).assignment.createMine({
			operationId: operation.id,
			name: 'Camille',
			assetTypeId: bike.id,
		})

		expect(await created).toMatchObject({ id: result.assetId, temporary: true })
		expect(await nextEventOfType(iterator, 'assignment.changed')).toMatchObject({
			userId,
			assetId: result.assetId,
		})
		await iterator.return?.()

		// `logSystemEvent` is fire-and-forget: poll for both rows.
		let codes: (string | null)[] = []
		for (let i = 0; i < 20 && codes.length < 2; i++) {
			const rows = await db
				.select({ code: logEntries.code })
				.from(logEntries)
				.where(
					and(eq(logEntries.operationId, operation.id), eq(logEntries.targetId, result.assetId)),
				)
			codes = rows.map((row) => row.code)
			if (codes.length < 2) await new Promise((resolve) => setTimeout(resolve, 50))
		}
		expect(codes.sort()).toEqual(['ASSET_CREATED', 'ASSIGNMENT_CHANGED'])
	})
})
