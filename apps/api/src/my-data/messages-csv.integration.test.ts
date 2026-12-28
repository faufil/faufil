import { assets, db, eq, messages, pool } from '@faufil/db'
import {
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '@faufil/shared/src/testing/router-harness'
import { afterAll, describe, expect, it } from 'vitest'

import { messagesCsv } from './messages-csv'

afterAll(async () => {
	await pool.end()
})

async function csvOf(userId: string): Promise<string> {
	let data = ''
	for await (const piece of messagesCsv(userId)) data += piece.data
	return data
}

describe('messages.csv of « Mes données »: the place joined', () => {
	it('gives the place she joined, a Moyen temporaire without its occupant’s name', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const [model] = await db.select().from(assets).where(eq(assets.id, asset.id))
		if (!model) throw new Error('asset missing')
		const temporaryId = crypto.randomUUID()
		await db.insert(assets).values({
			id: temporaryId,
			operationId: operation.id,
			organizationId: org.id,
			name: 'Léa Fontaine',
			assetTypeId: model.assetTypeId,
			statusId: model.statusId,
			temporary: true,
		})
		const base = {
			operationId: operation.id,
			targetType: 'operation' as const,
			authorId: userId,
			authorOrganizationId: org.id,
		}
		await db.insert(messages).values([
			{
				...base,
				id: crypto.randomUUID(),
				text: 'Citerne de Laval (44.68240, 5.45130)',
				location: {
					kind: 'poi',
					id: crypto.randomUUID(),
					name: 'Citerne de Laval',
					icon: null,
					lat: 44.6824,
					lon: 5.4513,
					positionAt: null,
				},
			},
			{
				...base,
				id: crypto.randomUUID(),
				text: 'Elle arrive',
				location: {
					kind: 'asset',
					id: temporaryId,
					name: 'Léa Fontaine',
					icon: null,
					lat: 44.7,
					lon: 5.5,
					positionAt: '2026-12-28T10:00:00.000Z',
				},
			},
		])

		const csv = await csvOf(userId)

		expect(csv.split('\r\n')[0]).toContain('lieu')
		expect(csv).toContain('Citerne de Laval (44.68240, 5.45130)')
		expect(csv).toContain('Moyen temporaire (44.70000, 5.50000)')
		expect(csv).not.toContain('Léa Fontaine')
	})
})
