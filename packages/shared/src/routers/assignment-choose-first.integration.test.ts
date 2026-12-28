import { and, assignments, db, eq, isNull, operationMembers, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	createParticipatingOrganizationAs,
	defaultAssetTypeId,
	nextEventOfType,
	signUpAndAuthenticate,
} from '../testing/router-harness'

import type { RealtimeEvent } from '../realtime-events'

afterAll(async () => {
	await pool.end()
})

// "Changement de moyen en libre-service" also covers the first Asset:
// a member of the Operation with no active Assignment lists the Assets of their
// own Organization and joins one, under the same rules as a switch.
describe('assignment.changeMine / listAvailableAssetsForChange without an Assignment', () => {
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

	// The PC creates the Operation with a first Asset (`crewedAsset`, one
	// person already on it) and the caller joins as `role`, with no Assignment.
	async function setUp(role: Role = 'MEMBER') {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset: crewedAsset } = await createOperationWithAssetAs(ctx, org.id)
		const crew = await addMember(operation.id, org.id, 'MEMBER')
		await createCaller(ctx).assignment.assign({
			operationId: operation.id,
			userId: crew.userId,
			assetId: crewedAsset.id,
		})
		const caller = await addMember(operation.id, org.id, role)
		return { ctx, org, operation, crewedAsset, crew, userId: caller.userId, userCtx: caller.ctx }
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

	it('lists the Assets of the caller’s Organization, with the Type icon and the crew names', async () => {
		const { operation, crewedAsset, userCtx } = await setUp()

		const available = await createCaller(userCtx).assignment.listAvailableAssetsForChange({
			operationId: operation.id,
		})

		expect(available).toHaveLength(1)
		expect(available[0]).toMatchObject({ id: crewedAsset.id })
		expect(available[0]?.assetTypeIcon).toEqual(expect.any(String))
		expect(available[0]?.crewNames).toHaveLength(1)
	})

	it('never lists an Asset or a crew member of another Organization', async () => {
		const { ctx, operation, crewedAsset, userCtx } = await setUp()
		const otherOrg = await createParticipatingOrganizationAs(ctx, operation.id)
		const otherAsset = await createCaller(ctx).asset.create({
			name: 'Autre org',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: otherOrg.id,
			operationId: operation.id,
			statusId: crewedAsset.statusId,
		})

		const available = await createCaller(userCtx).assignment.listAvailableAssetsForChange({
			operationId: operation.id,
		})

		expect(available.map((a) => a.id)).not.toContain(otherAsset.id)
	})

	it('returns an empty list to a member with no Organization in the Operation', async () => {
		const { operation } = await setUp()
		const { ctx: noOrgCtx } = await addMember(operation.id, null, 'MEMBER')

		const available = await createCaller(noOrgCtx).assignment.listAvailableAssetsForChange({
			operationId: operation.id,
		})

		expect(available).toEqual([])
	})

	it('assigns the caller to the chosen Asset, next to its crew', async () => {
		const { operation, crewedAsset, crew, userId, userCtx } = await setUp()

		const result = await createCaller(userCtx).assignment.changeMine({
			operationId: operation.id,
			assetId: crewedAsset.id,
		})

		expect(result).toMatchObject({ assetId: crewedAsset.id, endedAt: null })
		expect(result.temporaryAssetCleanup).toBeNull()
		expect(await activeAssignments(operation.id, userId)).toHaveLength(1)
		expect(await activeAssignments(operation.id, crew.userId)).toHaveLength(1)
	})

	it('leaves a single active Assignment after two simultaneous calls', async () => {
		const { ctx, org, operation, crewedAsset, userId, userCtx } = await setUp()
		const secondAsset = await createCaller(ctx).asset.create({
			name: 'VTT 2',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: org.id,
			operationId: operation.id,
			statusId: crewedAsset.statusId,
		})

		// Several calls at once so that, without the lock, two transactions
		// really overlap and both insert.
		await Promise.allSettled(
			Array.from({ length: 8 }, (_, i) =>
				createCaller(userCtx).assignment.changeMine({
					operationId: operation.id,
					assetId: i % 2 === 0 ? crewedAsset.id : secondAsset.id,
				}),
			),
		)

		expect(await activeAssignments(operation.id, userId)).toHaveLength(1)
	})

	it('allows an Acteur, an Éditeur and an Admin of the Operation', async () => {
		for (const role of ['ACTEUR', 'EDITOR', 'ADMIN'] as const) {
			const { operation, crewedAsset, userCtx } = await setUp(role)
			const result = await createCaller(userCtx).assignment.changeMine({
				operationId: operation.id,
				assetId: crewedAsset.id,
			})
			expect(result.assetId).toBe(crewedAsset.id)
		}
	})

	it('refuses an Observateur, for the list and the choice (FORBIDDEN)', async () => {
		const { operation, crewedAsset, userCtx } = await setUp('OBSERVER')

		await expect(
			createCaller(userCtx).assignment.listAvailableAssetsForChange({ operationId: operation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		await expect(
			createCaller(userCtx).assignment.changeMine({
				operationId: operation.id,
				assetId: crewedAsset.id,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('refuses the choice and the list when selfServiceAssetChangeEnabled is off (BAD_REQUEST)', async () => {
		const { ctx, operation, crewedAsset, userId, userCtx } = await setUp()
		await createCaller(ctx).operation.update({
			id: operation.id,
			selfServiceAssetChangeEnabled: false,
		})

		await expect(
			createCaller(userCtx).assignment.changeMine({
				operationId: operation.id,
				assetId: crewedAsset.id,
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		await expect(
			createCaller(userCtx).assignment.listAvailableAssetsForChange({ operationId: operation.id }),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		expect(await activeAssignments(operation.id, userId)).toHaveLength(0)
	})

	it('refuses an Asset of another Organization, a reserved one and an unavailable one (BAD_REQUEST)', async () => {
		const { ctx, org, operation, crewedAsset, userId, userCtx } = await setUp()
		const assetTypeId = await defaultAssetTypeId(ctx, operation.id)
		const statuses = await createCaller(ctx).assetStatus.list({ operationId: operation.id })
		const reserved = statuses.find((s) => s.isReserved)
		const unavailable = statuses.find((s) => s.code === 'unavailable')
		if (!reserved || !unavailable) throw new Error('statuses not seeded')
		const otherOrg = await createParticipatingOrganizationAs(ctx, operation.id)
		const targets = await Promise.all(
			[
				{ name: 'Autre org', organizationId: otherOrg.id, statusId: crewedAsset.statusId },
				{ name: 'Hors service', organizationId: org.id, statusId: reserved.id },
				{ name: 'Indisponible', organizationId: org.id, statusId: unavailable.id },
			].map((asset) =>
				createCaller(ctx).asset.create({ ...asset, assetTypeId, operationId: operation.id }),
			),
		)

		const listed = await createCaller(userCtx).assignment.listAvailableAssetsForChange({
			operationId: operation.id,
		})
		expect(listed.map((a) => a.id)).toEqual([crewedAsset.id])
		for (const target of targets) {
			await expect(
				createCaller(userCtx).assignment.changeMine({
					operationId: operation.id,
					assetId: target.id,
				}),
			).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		}
		expect(await activeAssignments(operation.id, userId)).toHaveLength(0)
	})

	it('writes "Léa → VL-3." to the Journal and a toast event with no origin', async () => {
		const { operation, crewedAsset, userId, userCtx } = await setUp()
		const subscription = await createCaller(userCtx).realtime.subscribe({
			operationId: operation.id,
		})
		const iterator = subscription[Symbol.asyncIterator]()
		const changed = nextEventOfType(iterator, 'assignment.changed')

		await createCaller(userCtx).assignment.changeMine({
			operationId: operation.id,
			assetId: crewedAsset.id,
		})

		expect(await changed).toMatchObject({ userId, assetId: crewedAsset.id })
		const selfChanged = await nextEventOfType(iterator, 'assignment.selfChanged')
		expect(selfChanged).toMatchObject({
			userId,
			fromAssetName: null,
			toAssetName: crewedAsset.name,
		})

		// `logSystemEvent` is fire-and-forget: wait for the live entry, as the
		// test in assignment-change-mine.integration.test.ts does.
		let entry: Extract<RealtimeEvent, { type: 'logEntry.created' }> | null = null
		for (let i = 0; i < 10 && !entry; i++) {
			const candidate = await nextEventOfType(iterator, 'logEntry.created')
			if (candidate.code === 'ASSIGNMENT_CHANGED') entry = candidate
		}
		await iterator.return?.()
		expect(entry).toMatchObject({ authorId: userId, targetId: crewedAsset.id })
		expect(entry?.content).toBe(`${selfChanged.userName} → ${crewedAsset.name}.`)
	})
})
