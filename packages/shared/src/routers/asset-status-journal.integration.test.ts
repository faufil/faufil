import { and, db, eq, logEntries, operationMembers, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// An uncustomized status (label null) is written in the Journal under its
// French default name, never its technical code; a customized label stays as is.

async function statusLinesOf(operationId: string, assetId: string) {
	return waitFor(async () => {
		const rows = await db
			.select()
			.from(logEntries)
			.where(
				and(
					eq(logEntries.operationId, operationId),
					eq(logEntries.code, 'ASSET_STATUS_CHANGED'),
					eq(logEntries.targetId, assetId),
				),
			)
		return rows.length > 0 ? rows.map((row) => row.content) : undefined
	})
}

async function statusOf(
	ctx: Parameters<typeof createCaller>[0],
	operationId: string,
	code: string,
) {
	const statuses = await createCaller(ctx).assetStatus.list({ operationId })
	const status = statuses.find((s) => s.code === code)
	if (!status) throw new Error(`${code} status not seeded`)
	return status
}

// An Admin's Operation with one asset, plus a crew member assigned to it.
async function setUpWithCrew() {
	const { ctx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
	const { userId, ctx: crewCtx } = await signUpAndAuthenticate()
	await db.insert(operationMembers).values({
		id: crypto.randomUUID(),
		operationId: operation.id,
		userId,
		organizationId: org.id,
		role: 'MEMBER',
	})
	await createCaller(ctx).assignment.assign({
		operationId: operation.id,
		userId,
		assetId: asset.id,
	})
	return { ctx, operation, asset, crew: createCaller(crewCtx) }
}

describe('Journal line of a status change', () => {
	it('asset.update writes the French default name of an uncustomized status', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const unavailable = await statusOf(ctx, operation.id, 'unavailable')

		await createCaller(ctx).asset.update({ id: asset.id, statusId: unavailable.id })

		expect(await statusLinesOf(operation.id, asset.id)).toEqual([`${asset.name} → Indisponible.`])
	})

	it('asset.update keeps a customized label as written', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		await pool.query(
			"UPDATE asset_status_definitions SET label='En rando' WHERE operation_id=$1 AND code='en_route'",
			[operation.id],
		)
		const enRoute = await statusOf(ctx, operation.id, 'en_route')

		await createCaller(ctx).asset.update({ id: asset.id, statusId: enRoute.id })

		expect(await statusLinesOf(operation.id, asset.id)).toEqual([`${asset.name} → En rando.`])
	})

	it('asset.setMyStatus writes the French default name of an uncustomized status', async () => {
		const { ctx, operation, asset, crew } = await setUpWithCrew()
		const unavailable = await statusOf(ctx, operation.id, 'unavailable')

		await crew.asset.setMyStatus({ operationId: operation.id, statusId: unavailable.id })

		expect(await statusLinesOf(operation.id, asset.id)).toEqual([`${asset.name} → Indisponible.`])
	})

	it('alert.raiseSos writes the end of the Pause with the French status name', async () => {
		const { ctx, operation, asset, crew } = await setUpWithCrew()
		await createCaller(ctx).operation.update({ id: operation.id, status: 'ACTIVE' })
		const unavailable = await statusOf(ctx, operation.id, 'unavailable')
		await crew.asset.setMyStatus({ operationId: operation.id, statusId: unavailable.id })

		await crew.alert.raiseSos({ operationId: operation.id })

		const line = await waitFor(async () =>
			(await statusLinesOf(operation.id, asset.id)).find((content) =>
				content.includes('fin de la Pause'),
			),
		)
		expect(line).toBe(`${asset.name} → Disponible (fin de la Pause par un SOS).`)
	})
})
