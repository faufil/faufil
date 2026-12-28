import { and, assets, db, operationMembers, pool } from '@faufil/db'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultAssetTypeId,
	signUpAndAuthenticate,
} from '../testing/router-harness'
import { afterAll, describe, expect, it } from 'vitest'

afterAll(async () => {
	await pool.end()
})

describe('assetStatus router', () => {
	it('seeds 5 status definitions copied from the org template, uncustomized labels null', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Status List Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const statuses = await caller.assetStatus.list({ operationId: operation.id })

		expect(statuses).toHaveLength(5)
		expect(statuses.filter((s) => s.isReserved)).toHaveLength(1)
		// A fresh org's template is uncustomized, so every copied
		// definition carries a null label ("resolve assets.statusDefaults.<code> per
		// locale"). Only `code`/`color`/`isReserved` are meaningful here. Assert by
		// code, not position: the template copy is an unordered SELECT.
		const byCode = new Map(statuses.map((s) => [s.code, s]))
		expect([...byCode.keys()].sort()).toEqual([
			'active',
			'available',
			'en_route',
			'out_of_service',
			'unavailable',
		])
		for (const s of statuses) expect(s.label).toBeNull()
		expect(byCode.get('out_of_service')?.isReserved).toBe(true)
		// Colors are copied verbatim from the template (ASSET_STATUS_DEFAULT_SEED).
		// Settled 2026-08-20 palette: `available` orange and `unavailable`
		// grey are the ones a palette change never actually delivered (the org template
		// stayed on its older seed the whole time); this is the
		// guard against that regression happening again.
		expect(byCode.get('available')?.color).toBe('#15803d')
		expect(byCode.get('en_route')?.color).toBe('#1d4ed8')
		expect(byCode.get('active')?.color).toBe('#6d28d9')
		expect(byCode.get('unavailable')?.color).toBe('#57534e')
		expect(byCode.get('out_of_service')?.color).toBe('#b91c1c')
	})

	// A customized template label is authoritative: operation.create
	// copies it verbatim into the Operation's definitions, while uncustomized codes
	// stay null (→ per-locale translation). This is the SOTA "En rando"/"Sur l'air"
	// case. The org editor isn't built yet, so drive the template directly.
	it('copies a customized (non-null) template label verbatim into the operation definitions', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		await pool.query(
			"UPDATE asset_status_templates SET label='Sur l''air' WHERE organization_id=$1 AND code='active'",
			[org.id],
		)
		await pool.query(
			"UPDATE asset_status_templates SET label='En rando' WHERE organization_id=$1 AND code='en_route'",
			[org.id],
		)

		const operation = await caller.operation.create({
			name: 'Custom Vocab Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const statuses = await caller.assetStatus.list({ operationId: operation.id })
		const byCode = new Map(statuses.map((s) => [s.code, s.label]))

		expect(byCode.get('active')).toBe("Sur l'air")
		expect(byCode.get('en_route')).toBe('En rando')
		// Untouched codes remain uncustomized → null → translated per locale.
		expect(byCode.get('available')).toBeNull()
		expect(byCode.get('unavailable')).toBeNull()
		expect(byCode.get('out_of_service')).toBeNull()
	})

	// Data migration (0036) remap. Exercises the same remap logic as the
	// migration SQL, scoped to one Operation to stay isolated on the shared test
	// DB: a pre-reseed Operation carrying `moving`/`waiting` defs, with an Asset
	// pointing at `waiting`, must end with `moving→en_route`, the `waiting` def
	// gone, and its Asset repointed to `available` — no orphaned FK.
	it('remaps a pre-reseed Operation: moving→en_route, waiting merged into available, assets repointed', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Status Migration Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		// Twist this Operation back to the pre-reseed shape by relabelling two of
		// its new defs to the retired codes.
		await pool.query(
			"UPDATE asset_status_definitions SET code='moving', label='En mouvement' WHERE operation_id=$1 AND code='en_route'",
			[operation.id],
		)
		await pool.query(
			"UPDATE asset_status_definitions SET code='waiting', label='En attente' WHERE operation_id=$1 AND code='unavailable'",
			[operation.id],
		)
		const {
			rows: [waiting],
		} = await pool.query(
			"SELECT id FROM asset_status_definitions WHERE operation_id=$1 AND code='waiting'",
			[operation.id],
		)
		const asset = await caller.asset.create({
			name: 'En attente',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: org.id,
			operationId: operation.id,
			statusId: waiting.id,
		})

		// Run the migration's remap logic, scoped to this Operation.
		await pool.query(
			"UPDATE asset_status_definitions SET code='en_route', label=CASE WHEN label='En mouvement' THEN 'En route' ELSE label END WHERE operation_id=$1 AND code='moving'",
			[operation.id],
		)
		await pool.query(
			`DO $$
			DECLARE w RECORD; avail_id uuid;
			BEGIN
				FOR w IN SELECT id, operation_id FROM asset_status_definitions WHERE code='waiting' AND operation_id='${operation.id}' LOOP
					SELECT id INTO avail_id FROM asset_status_definitions WHERE operation_id=w.operation_id AND code='available' LIMIT 1;
					IF avail_id IS NOT NULL THEN
						UPDATE assets SET status_id=avail_id WHERE status_id=w.id;
						DELETE FROM asset_status_definitions WHERE id=w.id;
					ELSE
						UPDATE asset_status_definitions SET code='available', label='Disponible' WHERE id=w.id;
					END IF;
				END LOOP;
			END $$;`,
		)

		const statuses = await caller.assetStatus.list({ operationId: operation.id })
		const codes = statuses.map((s) => s.code)
		// `moving` gone, `en_route` present with the refreshed label; no `waiting`.
		expect(codes).toContain('en_route')
		expect(codes).not.toContain('moving')
		expect(codes).not.toContain('waiting')
		expect(statuses.find((s) => s.code === 'en_route')?.label).toBe('En route')

		// The Asset that was on `waiting` is now on the Operation's `available` def.
		const availableId = statuses.find((s) => s.code === 'available')?.id
		const [reloaded] = (await caller.asset.list({ operationId: operation.id })).filter(
			(a) => a.id === asset.id,
		)
		expect(reloaded?.statusId).toBe(availableId)
	})
})

describe('asset.setMyStatus', () => {
	async function setUpAssignedMember(role: 'MEMBER' | 'OBSERVER' | 'ACTEUR' = 'MEMBER') {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const { userId, ctx: userCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			organizationId: org.id,
			role,
		})
		await createCaller(ctx).assignment.assign({
			operationId: operation.id,
			userId,
			assetId: asset.id,
		})

		const statuses = await createCaller(ctx).assetStatus.list({ operationId: operation.id })
		const targetStatus = statuses.find((s) => s.code === 'en_route')
		if (!targetStatus) throw new Error('en_route status not seeded')

		return { ctx, operation, asset, userCtx, targetStatus }
	}

	it("changes the statusId of the caller's currently assigned Asset", async () => {
		const { operation, asset, userCtx, targetStatus } = await setUpAssignedMember()

		const updated = await createCaller(userCtx).asset.setMyStatus({
			operationId: operation.id,
			statusId: targetStatus.id,
		})

		expect(updated.id).toBe(asset.id)
		expect(updated.statusId).toBe(targetStatus.id)
		expect(updated.name).toBe(asset.name)
		expect(updated.teamId).toBe(asset.teamId)

		const current = await createCaller(userCtx).assignment.myCurrent({ operationId: operation.id })
		expect(current?.assetStatusId).toBe(targetStatus.id)
	})

	it('rejects a caller with no active Assignment in the Operation (FORBIDDEN)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)
		const { ctx: outsiderCtx } = await signUpAndAuthenticate()
		const statuses = await createCaller(ctx).assetStatus.list({ operationId: operation.id })
		const targetStatus = statuses.find((s) => s.code === 'en_route')
		if (!targetStatus) throw new Error('en_route status not seeded')

		await expect(
			createCaller(outsiderCtx).asset.setMyStatus({
				operationId: operation.id,
				statusId: targetStatus.id,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('rejects an Observateur even when assigned to an Asset (FORBIDDEN)', async () => {
		const { operation, userCtx, targetStatus } = await setUpAssignedMember('OBSERVER')

		await expect(
			createCaller(userCtx).asset.setMyStatus({
				operationId: operation.id,
				statusId: targetStatus.id,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	// An ACTEUR has full Membre parity: can change their own Asset status.
	it('allows an ACTEUR assigned to an Asset, same as a Membre', async () => {
		const { operation, asset, userCtx, targetStatus } = await setUpAssignedMember('ACTEUR')

		const updated = await createCaller(userCtx).asset.setMyStatus({
			operationId: operation.id,
			statusId: targetStatus.id,
		})

		expect(updated.id).toBe(asset.id)
		expect(updated.statusId).toBe(targetStatus.id)
	})

	it('rejects a statusId that belongs to a different Operation (BAD_REQUEST)', async () => {
		const { ctx, operation, userCtx } = await setUpAssignedMember()
		const org2 = await createOrganizationAs(ctx)
		const otherOperation = await createCaller(ctx).operation.create({
			name: 'Other Operation',
			owningOrganizationId: org2.id,
			type: 'REAL',
		})
		const otherStatuses = await createCaller(ctx).assetStatus.list({
			operationId: otherOperation.id,
		})
		const foreignStatus = otherStatuses.find((s) => s.code === 'en_route')
		if (!foreignStatus) throw new Error('en_route status not seeded')

		await expect(
			createCaller(userCtx).asset.setMyStatus({
				operationId: operation.id,
				statusId: foreignStatus.id,
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
	})
})
