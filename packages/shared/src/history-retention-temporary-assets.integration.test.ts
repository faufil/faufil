import { assets, assignments, db, eq, inArray, logEntries, operations, pool } from '@faufil/db'
import { generateId } from '@faufil/domain'
import { afterAll, describe, expect, it, vi } from 'vitest'

import { sweepExpiredOperationHistory } from './history-retention'
import {
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from './testing/router-harness'

// The sweep's last step, made to fail for one chosen Operation: everything
// written before it in the same transaction must roll back.
const failFor = vi.hoisted(() => new Set<string>())
vi.mock('./routers/message-attachment-removal', async (importOriginal) => {
	const actual = await importOriginal<typeof import('./routers/message-attachment-removal')>()
	return {
		...actual,
		removeOperationAttachments: async (
			...args: Parameters<typeof actual.removeOperationAttachments>
		) => {
			if (failFor.has(args[1])) throw new Error('injected failure')
			return actual.removeOperationAttachments(...args)
		},
	}
})

afterAll(async () => {
	await pool.end()
})

const DAY_MS = 24 * 60 * 60 * 1000

async function closedOperationWith(names: string[]) {
	const { ctx, userId } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
	const temporaryIds: string[] = []
	for (const [index, name] of names.entries()) {
		const id = generateId()
		await db.insert(assets).values({
			id,
			operationId: operation.id,
			organizationId: org.id,
			name,
			assetTypeId: asset.assetTypeId,
			statusId: asset.statusId,
			temporary: true,
			// The second one archived: the sweep covers those too.
			archivedAt: index === 1 ? new Date() : null,
			createdAt: new Date(Date.now() + index * 1000),
		})
		await db.insert(assignments).values({
			id: generateId(),
			operationId: operation.id,
			userId,
			assetId: id,
			endedAt: new Date(),
		})
		temporaryIds.push(id)
	}
	await db
		.update(operations)
		.set({ status: 'CLOSED', closedAt: new Date(Date.now() - 181 * DAY_MS) })
		.where(eq(operations.id, operation.id))
	return { operationId: operation.id, ordinaryId: asset.id, ordinaryName: asset.name, temporaryIds }
}

async function names(ids: string[]) {
	const rows = await db
		.select({ id: assets.id, name: assets.name })
		.from(assets)
		.where(inArray(assets.id, ids))
	return ids.map((id) => rows.find((row) => row.id === id)?.name)
}

async function systemEntryFor(operationId: string, assetId: string, name: string) {
	const id = generateId()
	await db.insert(logEntries).values({
		id,
		operationId,
		kind: 'system',
		content: `Moyen ${name} créé`,
		visibility: 'OPERATION',
		code: 'ASSET_CREATED',
		level: '1',
		targetType: 'asset',
		targetId: assetId,
		targetLabel: name,
	})
	return id
}

describe('sweepExpiredOperationHistory and temporary Moyens', () => {
	it('replaces the name in the Moyen and its system entries, numbering each once', async () => {
		const { operationId, ordinaryId, ordinaryName, temporaryIds } = await closedOperationWith([
			'Jeanne Leroy',
			'Luc Morel',
		])
		const [first, second] = temporaryIds as [string, string]
		const systemId = await systemEntryFor(operationId, first, 'Jeanne Leroy')
		const manualId = generateId()
		await db.insert(logEntries).values({
			id: manualId,
			operationId,
			authorLabel: 'Jeanne Leroy',
			kind: 'manual',
			content: 'Jeanne Leroy est au point de rendez-vous',
			visibility: 'OPERATION',
		})

		await sweepExpiredOperationHistory()

		expect(await names([first, second, ordinaryId])).toEqual([
			'Moyen temporaire 1',
			'Moyen temporaire 2',
			ordinaryName,
		])
		const [system] = await db.select().from(logEntries).where(eq(logEntries.id, systemId))
		expect(system?.targetLabel).toBe('Moyen temporaire 1')
		expect(system?.content).not.toContain('Jeanne Leroy')
		const [manual] = await db.select().from(logEntries).where(eq(logEntries.id, manualId))
		expect(manual?.content).toBe('Jeanne Leroy est au point de rendez-vous')

		const [before] = await db.select().from(assets).where(eq(assets.id, first))
		await sweepExpiredOperationHistory()
		const [after] = await db.select().from(assets).where(eq(assets.id, first))
		expect(after).toEqual(before)
		expect(await names([second])).toEqual(['Moyen temporaire 2'])
	})

	it('replaces an older name a hand rename left in the Journal', async () => {
		const { operationId, temporaryIds } = await closedOperationWith(['Binôme nord'])
		const [temporaryId] = temporaryIds as [string]
		const systemId = await systemEntryFor(operationId, temporaryId, 'Jeanne Leroy')

		await sweepExpiredOperationHistory()

		const [system] = await db.select().from(logEntries).where(eq(logEntries.id, systemId))
		expect(system?.content).toBe('Moyen Moyen temporaire 1 créé')
	})

	it('catches up an Operation anonymized before the rename existed', async () => {
		const { operationId, temporaryIds } = await closedOperationWith(['Paul Martin'])
		const systemId = await systemEntryFor(operationId, temporaryIds[0] as string, 'Paul Martin')
		// Anonymized by an earlier sweep: stamped, name left as it was.
		await db
			.update(operations)
			.set({ historyAnonymizedAt: new Date() })
			.where(eq(operations.id, operationId))

		const result = await sweepExpiredOperationHistory()

		expect(result.caughtUp).toBeGreaterThanOrEqual(1)
		expect(await names(temporaryIds)).toEqual(['Moyen temporaire 1'])
		const [system] = await db.select().from(logEntries).where(eq(logEntries.id, systemId))
		expect(system?.targetLabel).toBe('Moyen temporaire 1')
		expect(system?.content).toBe('Moyen Moyen temporaire 1 créé')
	})

	it('rolls everything back for the Operation when a step fails', async () => {
		const { operationId, temporaryIds } = await closedOperationWith(['Inès Roux'])
		const [temporaryId] = temporaryIds as [string]
		const systemId = await systemEntryFor(operationId, temporaryId, 'Inès Roux')
		failFor.add(operationId)

		try {
			await expect(sweepExpiredOperationHistory()).rejects.toThrow('injected failure')
		} finally {
			failFor.delete(operationId)
		}

		expect(await names([temporaryId])).toEqual(['Inès Roux'])
		const [system] = await db.select().from(logEntries).where(eq(logEntries.id, systemId))
		expect(system?.targetLabel).toBe('Inès Roux')
		const [assignment] = await db
			.select()
			.from(assignments)
			.where(eq(assignments.assetId, temporaryId))
		expect(assignment?.userId).not.toBeNull()
		const [operation] = await db.select().from(operations).where(eq(operations.id, operationId))
		expect(operation?.historyAnonymizedAt).toBeNull()
	})
})
