import { and, db, eq, instanceAuditLog, instanceManagers, logEntries, pool } from '@faufil/db'
import { afterAll, describe, expect, it, vi } from 'vitest'

import { logSystemEvent } from '../system-journal'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

// Split from instance-admin.integration.test.ts rather than
// appended to it: that file is already at its file-size ratchet baseline (see
// scripts/check-file-size.mjs), same "split the monolith" precedent
// log-entry-export.integration.test.ts already follows for the same reason.
afterAll(async () => {
	await pool.end()
})

describe('instanceAdmin.getOperationJournal (cross-Operation Journal read)', () => {
	it('rejects a non-manager with FORBIDDEN', async () => {
		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		const { ctx: creatorCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(creatorCtx)
		const { operation } = await createOperationWithAssetAs(creatorCtx, org.id)

		await expect(
			createCaller(strangerCtx).instanceAdmin.getOperationJournal({
				operationId: operation.id,
				limit: 10,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('reads every entry regardless of visibility, LEFT-joining an anonymized system entry and keeping a manual entry’s permanent author label', async () => {
		const { userId: managerId, ctx: managerCtx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId: managerId })
		const { ctx: creatorCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(creatorCtx)
		const { operation } = await createOperationWithAssetAs(creatorCtx, org.id)
		const creatorCaller = createCaller(creatorCtx)

		// ORGANIZATION-scoped: an ordinary Operation member reading via
		// `logEntry.list` would need to share this Organization to see it — the
		// Instance Manager isn't a member of the Operation at all, and must still
		// see it: this read has no visibility filter, by decision.
		const manual = await creatorCaller.logEntry.create({
			operationId: operation.id,
			content: 'Note interne organisation.',
			visibility: 'ORGANIZATION',
		})

		await logSystemEvent({
			operationId: operation.id,
			actorId: creatorCtx.session?.user.id ?? '',
			code: 'ASSET_DELETED',
			description: 'Moyen supprimé (anonymisé ensuite).',
			visibility: 'OPERATION',
		})
		const [toAnonymize] = await db
			.select()
			.from(logEntries)
			.where(and(eq(logEntries.operationId, operation.id), eq(logEntries.code, 'ASSET_DELETED')))
		if (!toAnonymize) throw new Error('expected the seeded ASSET_DELETED entry')
		// Simulates account deletion's ON DELETE SET NULL for both kinds — the system
		// entry's anonymization is its authorId going null, and the manual
		// entry's author account being deleted afterward (its authorLabel
		// snapshot must survive that).
		await db.update(logEntries).set({ authorId: null }).where(eq(logEntries.id, toAnonymize.id))
		await db.update(logEntries).set({ authorId: null }).where(eq(logEntries.id, manual.id))

		const result = await createCaller(managerCtx).instanceAdmin.getOperationJournal({
			operationId: operation.id,
			limit: 10,
		})

		const manualRow = result.rows.find((row) => row.id === manual.id)
		const anonymizedRow = result.rows.find((row) => row.id === toAnonymize.id)
		expect(manualRow).toBeDefined()
		expect(manualRow?.authorId).toBeNull()
		expect(manualRow?.authorName).toBe('Router Test User')
		expect(anonymizedRow).toBeDefined()
		expect(anonymizedRow?.authorId).toBeNull()
		expect(anonymizedRow?.authorName).toBeNull()
	})

	it('applies the same filter semantics as logEntry.list (kind/level/period)', async () => {
		const { userId: managerId, ctx: managerCtx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId: managerId })
		const { ctx: creatorCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(creatorCtx)
		const { operation } = await createOperationWithAssetAs(creatorCtx, org.id)
		const creatorCaller = createCaller(creatorCtx)

		await creatorCaller.logEntry.create({
			operationId: operation.id,
			content: 'Manuelle.',
			visibility: 'OPERATION',
		})
		await logSystemEvent({
			operationId: operation.id,
			actorId: creatorCtx.session?.user.id ?? '',
			code: 'ASSET_CREATED',
			description: 'Moyen créé.',
			visibility: 'OPERATION',
		})

		const filtered = await createCaller(managerCtx).instanceAdmin.getOperationJournal({
			operationId: operation.id,
			filter: { kinds: ['system'] },
			limit: 10,
		})
		expect(filtered.rows.length).toBeGreaterThan(0)
		expect(filtered.rows.every((row) => row.kind === 'system')).toBe(true)
		expect(filtered.rows.some((row) => row.code === 'ASSET_CREATED')).toBe(true)
	})

	it('audits exactly once per opening, not per paginated page, naming the Operation/Organization', async () => {
		const { userId: managerId, ctx: managerCtx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId: managerId })
		const { ctx: creatorCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(creatorCtx)
		const { operation } = await createOperationWithAssetAs(creatorCtx, org.id)
		const creatorCaller = createCaller(creatorCtx)
		for (let i = 0; i < 3; i++) {
			await creatorCaller.logEntry.create({
				operationId: operation.id,
				content: `Entrée ${i}.`,
				visibility: 'OPERATION',
			})
		}

		const page1 = await createCaller(managerCtx).instanceAdmin.getOperationJournal({
			operationId: operation.id,
			limit: 2,
		})
		expect(page1.nextCursor).not.toBeNull()
		await createCaller(managerCtx).instanceAdmin.getOperationJournal({
			operationId: operation.id,
			limit: 2,
			cursor: page1.nextCursor,
		})

		const auditRows = await db
			.select()
			.from(instanceAuditLog)
			.where(
				and(
					eq(instanceAuditLog.actorUserId, managerId),
					eq(instanceAuditLog.targetId, operation.id),
				),
			)
		expect(auditRows).toHaveLength(1)
		expect(auditRows[0]?.action).toBe('operationJournal.viewed')
		expect(auditRows[0]?.targetType).toBe('operation')
		expect(auditRows[0]?.description).toContain(operation.name)
		expect((auditRows[0]?.metadata as { organizationId?: string } | null)?.organizationId).toBe(
			org.id,
		)
	})

	it('is fail-closed: a failed audit write serves no entry', async () => {
		const { userId: managerId, ctx: managerCtx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId: managerId })
		const { ctx: creatorCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(creatorCtx)
		const { operation } = await createOperationWithAssetAs(creatorCtx, org.id)
		await createCaller(creatorCtx).logEntry.create({
			operationId: operation.id,
			content: 'Entrée.',
			visibility: 'OPERATION',
		})

		const auditModule = await import('../instance-audit')
		const spy = vi
			.spyOn(auditModule, 'logInstanceAuditEvent')
			.mockRejectedValueOnce(new Error('simulated audit-sink failure'))

		await expect(
			createCaller(managerCtx).instanceAdmin.getOperationJournal({
				operationId: operation.id,
				limit: 10,
			}),
		).rejects.toThrow('simulated audit-sink failure')

		spy.mockRestore()
	})
})

describe('instanceAdmin.listRecentActions (cross-Operation "actions récentes" flow)', () => {
	it('rejects a non-manager with FORBIDDEN', async () => {
		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(strangerCtx).instanceAdmin.listRecentActions({ limit: 10 }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('spans every Operation, each row carrying its own Operation and owning Organization, newest first', async () => {
		const { userId: managerId, ctx: managerCtx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId: managerId })
		const { ctx: creatorCtx } = await signUpAndAuthenticate()
		const orgA = await createOrganizationAs(creatorCtx)
		const orgB = await createOrganizationAs(creatorCtx)
		const { operation: opA } = await createOperationWithAssetAs(creatorCtx, orgA.id)
		const { operation: opB } = await createOperationWithAssetAs(creatorCtx, orgB.id)
		const creatorCaller = createCaller(creatorCtx)
		await creatorCaller.logEntry.create({
			operationId: opA.id,
			content: 'A.',
			visibility: 'OPERATION',
		})
		await creatorCaller.logEntry.create({
			operationId: opB.id,
			content: 'B.',
			visibility: 'OPERATION',
		})

		const result = await createCaller(managerCtx).instanceAdmin.listRecentActions({ limit: 50 })
		const rowA = result.rows.find((row) => row.content === 'A.')
		const rowB = result.rows.find((row) => row.content === 'B.')
		expect(rowA?.operationId).toBe(opA.id)
		expect(rowA?.organizationId).toBe(orgA.id)
		expect(rowA?.operationName).toBe(opA.name)
		expect(rowB?.operationId).toBe(opB.id)
		expect(rowB?.organizationId).toBe(orgB.id)
		// Newest first: B was created after A.
		const indexA = result.rows.findIndex((row) => row.id === rowA?.id)
		const indexB = result.rows.findIndex((row) => row.id === rowB?.id)
		expect(indexB).toBeLessThan(indexA)
	})

	it('audits exactly once per opening, not per paginated page, naming the window rather than an Operation', async () => {
		const { userId: managerId, ctx: managerCtx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId: managerId })
		const { ctx: creatorCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(creatorCtx)
		const { operation } = await createOperationWithAssetAs(creatorCtx, org.id)
		const creatorCaller = createCaller(creatorCtx)
		for (let i = 0; i < 3; i++) {
			await creatorCaller.logEntry.create({
				operationId: operation.id,
				content: `Entrée ${i}.`,
				visibility: 'OPERATION',
			})
		}

		const page1 = await createCaller(managerCtx).instanceAdmin.listRecentActions({ limit: 2 })
		await createCaller(managerCtx).instanceAdmin.listRecentActions({
			limit: 2,
			cursor: page1.nextCursor,
		})

		const auditRows = await db
			.select()
			.from(instanceAuditLog)
			.where(
				and(
					eq(instanceAuditLog.actorUserId, managerId),
					eq(instanceAuditLog.action, 'instanceJournal.recentActionsViewed'),
				),
			)
		expect(auditRows).toHaveLength(1)
		expect(auditRows[0]?.targetType).toBeNull()
		expect(auditRows[0]?.targetId).toBeNull()
		expect(auditRows[0]?.description).toContain('actions récentes')
		expect(auditRows[0]?.description).not.toContain(operation.name)
	})

	it('is fail-closed: a failed audit write serves no entry', async () => {
		const { userId: managerId, ctx: managerCtx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId: managerId })

		const auditModule = await import('../instance-audit')
		const spy = vi
			.spyOn(auditModule, 'logInstanceAuditEvent')
			.mockRejectedValueOnce(new Error('simulated audit-sink failure'))

		await expect(
			createCaller(managerCtx).instanceAdmin.listRecentActions({ limit: 10 }),
		).rejects.toThrow('simulated audit-sink failure')

		spy.mockRestore()
	})
})
