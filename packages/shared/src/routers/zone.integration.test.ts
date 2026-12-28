import { and, db, eq, operationMembers, pool, zoneStatusChanges, zones } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'
import {
	createCaller,
	createOrganizationAs,
	defaultZoneTypeId,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

describe('zone router', () => {
	const square = {
		type: 'Polygon' as const,
		coordinates: [
			[
				[2.35, 48.85],
				[2.36, 48.85],
				[2.36, 48.86],
				[2.35, 48.86],
				[2.35, 48.85],
			] as [number, number][],
		],
	}

	it('create/list/update/delete round-trips a Zone, geometry included', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Zone Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const zoneType = await caller.zoneType.create({
			operationId: operation.id,
			name: 'Zone interdite',
			strokeColor: '#ef4444',
			strokeStyle: 'dashed',
			strokeWidth: 3,
		})

		const zone = await caller.zone.create({
			operationId: operation.id,
			name: 'Zone tempête',
			type: 'interdite',
			zoneTypeId: zoneType.id,
			geometry: square,
		})
		expect(zone.status).toBe('actif')
		expect(zone.geometry).toEqual(square)

		const listed = await caller.zone.list({ operationId: operation.id })
		expect(listed.map((z) => z.id)).toContain(zone.id)

		const updated = await caller.zone.update({ id: zone.id, name: 'Zone tempête renommée' })
		expect(updated.name).toBe('Zone tempête renommée')

		// Vertex editing — the whole polygon is replaced wholesale via the
		// same generic update, no dedicated endpoint.
		const movedSquare = {
			type: 'Polygon' as const,
			coordinates: [
				[
					[2.4, 48.9],
					[2.5, 48.9],
					[2.5, 48.95],
					[2.4, 48.95],
					[2.4, 48.9],
				] as [number, number][],
			],
		}
		const reshaped = await caller.zone.update({ id: zone.id, geometry: movedSquare })
		expect(reshaped.geometry).toEqual(movedSquare)

		await caller.zone.delete({ id: zone.id })
		const afterDelete = await caller.zone.list({ operationId: operation.id })
		expect(afterDelete.map((z) => z.id)).not.toContain(zone.id)
	})

	it('setStatus flips status and appends a zone_status_changes history row', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Zone Status Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const zoneType = await caller.zoneType.create({
			operationId: operation.id,
			name: 'Zone info',
			strokeColor: '#3b82f6',
			strokeStyle: 'solid',
			strokeWidth: 2,
		})
		const zone = await caller.zone.create({
			operationId: operation.id,
			name: 'Zone à lever',
			type: 'information',
			zoneTypeId: zoneType.id,
			geometry: square,
		})

		const raised = await caller.zone.setStatus({ id: zone.id, status: 'levé' })
		expect(raised.status).toBe('levé')

		const reactivated = await caller.zone.setStatus({ id: zone.id, status: 'actif' })
		expect(reactivated.status).toBe('actif')

		const history = await db
			.select()
			.from(zoneStatusChanges)
			.where(eq(zoneStatusChanges.zoneId, zone.id))
		expect(history).toHaveLength(2)
		expect(history.map((h) => h.status)).toEqual(['levé', 'actif'])
		expect(history.every((h) => h.changedByUserId === userId)).toBe(true)
	})

	// A zoneTypeId from another Operation's catalog used to reach the
	// insert unchecked, even though it's a real row.
	it('rejects create/update with a zoneTypeId from a different Operation', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Zone Cross-Op Type Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const otherOperation = await caller.operation.create({
			name: 'Zone Cross-Op Type Op (other)',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const foreignZoneTypeId = await defaultZoneTypeId(ctx, otherOperation.id)

		await expect(
			caller.zone.create({
				operationId: operation.id,
				name: 'Zone type étranger',
				zoneTypeId: foreignZoneTypeId,
				geometry: square,
			}),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })

		const zoneType = await caller.zoneType.create({
			operationId: operation.id,
			name: 'Zone valide',
			strokeColor: '#000000',
			strokeStyle: 'solid',
			strokeWidth: 2,
		})
		const zone = await caller.zone.create({
			operationId: operation.id,
			name: 'Zone valide',
			zoneTypeId: zoneType.id,
			geometry: square,
		})
		await expect(
			caller.zone.update({ id: zone.id, zoneTypeId: foreignZoneTypeId }),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
	})

	it('zone CRUD rejects a Member (Operation-Role gate, FORBIDDEN)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const adminCaller = createCaller(adminCtx)
		const operation = await adminCaller.operation.create({
			name: 'Zone Auth Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const zoneType = await adminCaller.zoneType.create({
			operationId: operation.id,
			name: 'Zone gate test',
			strokeColor: '#000000',
			strokeStyle: 'solid',
			strokeWidth: 2,
		})
		const zone = await adminCaller.zone.create({
			operationId: operation.id,
			name: 'Zone gate test',
			type: 'information',
			zoneTypeId: zoneType.id,
			geometry: square,
		})

		const { ctx: memberCtx, userId: memberUserId } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: memberUserId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		const memberCaller = createCaller(memberCtx)

		await expect(
			memberCaller.zone.create({
				operationId: operation.id,
				name: 'Should Not Exist',
				type: 'information',
				zoneTypeId: zoneType.id,
				geometry: square,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		await expect(
			memberCaller.zone.setStatus({ id: zone.id, status: 'levé' }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		await expect(memberCaller.zone.delete({ id: zone.id })).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
	})

	// Review — zoneSchema's `.output()` must not re-apply the input
	// bounds: import-batch.ts inserts Zone geometry straight from a parsed file,
	// bypassing createZoneInputSchema entirely, so a Zone with far more than
	// 1000 vertices per ring (or a name longer than MAX_SHORT_TEXT_LENGTH) can
	// exist in the table. If the output schema re-bounded these, one such row
	// would throw for the whole Operation's zone.list, on top of rejecting new writes.
	it('lists a pre-existing over-limit Zone instead of failing output validation', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Zone Over-Limit Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const zoneType = await caller.zoneType.create({
			operationId: operation.id,
			name: 'Zone import',
			strokeColor: '#000000',
			strokeStyle: 'solid',
			strokeWidth: 2,
		})

		const hugeRing: [number, number][] = Array.from({ length: 5000 }, (_, i) => [
			i * 0.0001,
			i * 0.0001,
		])
		hugeRing.push(hugeRing[0])

		const [inserted] = await db
			.insert(zones)
			.values({
				id: crypto.randomUUID(),
				operationId: operation.id,
				name: 'x'.repeat(100_000),
				type: 'information',
				zoneTypeId: zoneType.id,
				geometry: { type: 'Polygon', coordinates: [hugeRing] },
			})
			.returning()

		const listed = await caller.zone.list({ operationId: operation.id })
		const fetched = listed.find((z) => z.id === inserted.id)
		expect(fetched).toBeDefined()
		expect(fetched?.geometry.coordinates[0]).toHaveLength(5001)
		expect(fetched?.name).toHaveLength(100_000)
	})
})

describe('Zone kind default from Zone Type', () => {
	const square = {
		type: 'Polygon' as const,
		coordinates: [
			[
				[2.35, 48.85],
				[2.36, 48.85],
				[2.36, 48.86],
				[2.35, 48.86],
				[2.35, 48.85],
			] as [number, number][],
		],
	}

	it('copies a Zone Type Template defaultKind into the Operation copy at operation.create', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)

		await caller.zoneTypeTemplate.create({
			organizationId: org.id,
			name: 'Périmètre interdit',
			strokeColor: '#ef4444',
			strokeStyle: 'dashed',
			strokeWidth: 3,
			defaultKind: 'interdite',
		})

		const operation = await caller.operation.create({
			name: 'Zone Snapshot Copy Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const zoneTypes = await caller.zoneType.list({ operationId: operation.id })
		const copied = zoneTypes.find((zt) => zt.name === 'Périmètre interdit')
		expect(copied?.defaultKind).toBe('interdite')
		// The seeded defaults keep their own kind.
		expect(zoneTypes.find((zt) => zt.name === 'Information')?.defaultKind).toBe('information')
		expect(zoneTypes.find((zt) => zt.name === 'Interdite')?.defaultKind).toBe('interdite')
	})

	it('seeds zone.create from the chosen Zone Type defaultKind when type is omitted, and lets an explicit type override', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Zone Inherit Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const interditeType = await caller.zoneType.create({
			operationId: operation.id,
			name: 'Zone interdite',
			strokeColor: '#ef4444',
			strokeStyle: 'dashed',
			strokeWidth: 3,
			defaultKind: 'interdite',
		})

		// Omitted → inherits the Type's defaultKind (interdite).
		const inherited = await caller.zone.create({
			operationId: operation.id,
			name: 'Zone héritée',
			zoneTypeId: interditeType.id,
			geometry: square,
		})
		expect(inherited.type).toBe('interdite')

		// Explicit information → overrides the interdite Type default.
		const overridden = await caller.zone.create({
			operationId: operation.id,
			name: 'Zone surchargée',
			type: 'information',
			zoneTypeId: interditeType.id,
			geometry: square,
		})
		expect(overridden.type).toBe('information')

		// A Type left at the default `information` seeds information when omitted.
		const infoType = await caller.zoneType.create({
			operationId: operation.id,
			name: 'Zone info',
			strokeColor: '#3b82f6',
			strokeStyle: 'solid',
			strokeWidth: 2,
		})
		const info = await caller.zone.create({
			operationId: operation.id,
			name: 'Zone info tracée',
			zoneTypeId: infoType.id,
			geometry: square,
		})
		expect(info.type).toBe('information')
	})

	it('does not retro-change already-drawn Zones when the Zone Type defaultKind is edited (snapshot)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Zone Snapshot Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const zoneType = await caller.zoneType.create({
			operationId: operation.id,
			name: 'Catégorie neutre',
			strokeColor: '#3b82f6',
			strokeStyle: 'solid',
			strokeWidth: 2,
		})
		const drawn = await caller.zone.create({
			operationId: operation.id,
			name: 'Zone figée',
			zoneTypeId: zoneType.id,
			geometry: square,
		})
		expect(drawn.type).toBe('information')

		// Flip the Type's default afterwards.
		await caller.zoneType.update({ id: zoneType.id, defaultKind: 'interdite' })

		const [reloaded] = (await caller.zone.list({ operationId: operation.id })).filter(
			(z) => z.id === drawn.id,
		)
		// Still information: the drawn Zone is a snapshot, not a live binding.
		expect(reloaded?.type).toBe('information')
	})

	// The read-scoping floor: `list` used to be readable by any
	// logged-in caller who merely knew an operationId, no relationship to the
	// Operation required.
	it('list rejects a caller with no membership on the Operation', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Zone Authz Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(strangerCtx).zone.list({ operationId: operation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})
})
