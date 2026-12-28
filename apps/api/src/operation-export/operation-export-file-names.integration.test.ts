import { assetPositionHistory, assets, db, eq, pool } from '@faufil/db'
import type { Context } from '@faufil/shared'
import {
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '@faufil/shared/src/testing/router-harness'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { exportPieces } from './build'
import { loadExportContext } from './read'

// Two Moyens of the same name are read in the order of their ids, which are
// random: both orders are forced here.
describe('trace files of two Moyens of the same name', () => {
	let ctx: Context
	let organizationId: string

	beforeAll(async () => {
		ctx = (await signUpAndAuthenticate()).ctx
		organizationId = (await createOrganizationAs(ctx)).id
	})

	afterAll(async () => {
		await pool.end()
	})

	async function traceFiles(withPositions: Array<'low' | 'high'>) {
		const { operation, asset } = await createOperationWithAssetAs(ctx, organizationId)
		const [template] = await db.select().from(assets).where(eq(assets.id, asset.id))
		if (!template) throw new Error('no asset')
		const suffix = crypto.randomUUID().slice(1)
		const ids = { low: `0${suffix}`, high: `f${suffix}` }
		// The template Moyen stays: it has no position, so no file either.
		await db.insert(assets).values([
			{ ...template, id: ids.low, name: 'VSAV Echo' },
			{ ...template, id: ids.high, name: 'VSAV Echo' },
		])
		await db.insert(assetPositionHistory).values(
			withPositions.map((which, minute) => ({
				id: crypto.randomUUID(),
				assetId: ids[which],
				operationId: operation.id,
				lat: 45.7,
				lon: 4.8,
				heading: 0,
				speed: 0,
				capturedAt: new Date(Date.UTC(2026, 11, 20, 8, minute)),
			})),
		)
		const context = await loadExportContext(operation.id, false)
		if (!context) throw new Error('no export context')
		const files = new Set<string>()
		const header = { exportedAt: new Date(), author: null }
		for await (const piece of exportPieces(context, ['traces'], header)) files.add(piece.file)
		return [...files].filter((name) => name.startsWith('traces/')).sort()
	}

	it('gives no name to the one without positions, whichever comes first', async () => {
		expect(await traceFiles(['high'])).toEqual(['traces/VSAV-Echo.gpx'])
		expect(await traceFiles(['low'])).toEqual(['traces/VSAV-Echo.gpx'])
	})

	it('writes two files when both have positions', async () => {
		expect(await traceFiles(['low', 'high'])).toEqual([
			'traces/VSAV-Echo-2.gpx',
			'traces/VSAV-Echo.gpx',
		])
	})
})
