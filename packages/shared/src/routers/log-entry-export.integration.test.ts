import { and, db, eq, logEntries, operationMembers, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { logSystemEvent } from '../system-journal'
import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

// Split from log-entry.integration.test.ts (not appended to it):
// that file is already at its file-size ratchet baseline, and `exportEntries` is
// substantial enough on its own to warrant its own file, same "split the
// monolith" precedent every other `<router>.integration.test.ts` in this
// directory already follows.
afterAll(async () => {
	await pool.end()
})

describe('logEntry.exportEntries', () => {
	it('is gated Admin/Editor, refused for Member', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const adminCaller = createCaller(adminCtx)
		const operation = await adminCaller.operation.create({
			name: 'Journal Export Gate Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const { userId: memberUserId, ctx: memberCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: memberUserId,
			organizationId: org.id,
			role: 'MEMBER',
		})

		await expect(
			createCaller(memberCtx).logEntry.exportEntries({
				operationId: operation.id,
				format: 'csv',
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		// An Admin passes, and gets its own entry back.
		await adminCaller.logEntry.create({
			operationId: operation.id,
			content: 'Note pour export.',
			visibility: 'OPERATION',
		})
		const exported = await adminCaller.logEntry.exportEntries({
			operationId: operation.id,
			format: 'csv',
		})
		expect(exported).toHaveLength(1)
	})

	it('renders every entry with no 200-row cap, unlike list', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const adminCaller = createCaller(adminCtx)
		const operation = await adminCaller.operation.create({
			name: 'Journal Export No-Cap Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		await db.insert(logEntries).values(
			Array.from({ length: 205 }, (_, i) => ({
				id: crypto.randomUUID(),
				operationId: operation.id,
				authorId: adminCtx.session?.user.id ?? '',
				kind: 'system' as const,
				content: 'Battement.',
				visibility: 'OPERATION' as const,
				code: 'FIELD_DEVICE_HEARTBEAT' as const,
				level: '1' as const,
				createdAt: new Date(Date.now() + i * 1000),
			})),
		)

		const capped = await adminCaller.logEntry.list({ operationId: operation.id })
		expect(capped).toHaveLength(200)

		const exported = await adminCaller.logEntry.exportEntries({
			operationId: operation.id,
			format: 'csv',
		})
		// The query runs before the trace write below it in the procedure, so the
		// export payload itself never includes the very trace entry it triggers —
		// see the dedicated "writes its own JOURNAL_EXPORTED trace" test for that.
		expect(exported.length).toBe(205)
	})

	it('resolves author as the permanent manual snapshot, the live name while a system entry is still attributable, and null once anonymized — never inventing a name', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const adminCaller = createCaller(adminCtx)
		const operation = await adminCaller.operation.create({
			name: 'Journal Export Anonymization Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const manual = await adminCaller.logEntry.create({
			operationId: operation.id,
			content: 'Narration manuelle.',
			visibility: 'OPERATION',
		})
		await logSystemEvent({
			operationId: operation.id,
			actorId: adminCtx.session?.user.id ?? '',
			code: 'ASSET_CREATED',
			description: 'Moyen créé (encore attribuable).',
			visibility: 'OPERATION',
		})
		const [attributableSystemRow] = await db
			.select()
			.from(logEntries)
			.where(and(eq(logEntries.operationId, operation.id), eq(logEntries.code, 'ASSET_CREATED')))

		await logSystemEvent({
			operationId: operation.id,
			actorId: adminCtx.session?.user.id ?? '',
			code: 'ASSET_DELETED',
			description: 'Moyen supprimé (anonymisé ensuite).',
			visibility: 'OPERATION',
		})
		const [toAnonymizeRow] = await db
			.select()
			.from(logEntries)
			.where(and(eq(logEntries.operationId, operation.id), eq(logEntries.code, 'ASSET_DELETED')))
		// Simulates account deletion's ON DELETE SET NULL: a system entry's anonymization
		// *is* its authorId going null, with no name ever backfilled onto it.
		await db.update(logEntries).set({ authorId: null }).where(eq(logEntries.id, toAnonymizeRow.id))
		// Simulates the account behind the manual entry being deleted afterward:
		// authorId goes null too, but authorLabel (the permanent snapshot) stays.
		await db.update(logEntries).set({ authorId: null }).where(eq(logEntries.id, manual.id))

		const exported = await adminCaller.logEntry.exportEntries({
			operationId: operation.id,
			format: 'xlsx',
		})
		const exportedManual = exported.find((e) => e.id === manual.id)
		const exportedAttributable = exported.find((e) => e.id === attributableSystemRow.id)
		const exportedAnonymized = exported.find((e) => e.id === toAnonymizeRow.id)

		expect(exportedManual?.author).toBe('Router Test User')
		expect(exportedAttributable?.author).toBe('Router Test User')
		expect(exportedAnonymized?.author).toBeNull()
	})

	it('applies the same filter semantics as list', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const adminCaller = createCaller(adminCtx)
		const operation = await adminCaller.operation.create({
			name: 'Journal Export Filter Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const manual = await adminCaller.logEntry.create({
			operationId: operation.id,
			content: 'Manuelle.',
			visibility: 'OPERATION',
		})
		await logSystemEvent({
			operationId: operation.id,
			actorId: adminCtx.session?.user.id ?? '',
			code: 'ASSET_CREATED',
			description: 'Automatique.',
			visibility: 'OPERATION',
		})

		const exported = await adminCaller.logEntry.exportEntries({
			operationId: operation.id,
			filter: { kinds: ['manual'] },
			format: 'csv',
		})
		expect(exported.map((e) => e.id)).toEqual([manual.id])
	})

	it("excludes an ORGANIZATION-scoped entry from a different Organization — the exported perimeter matches the caller's own reading rights", async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const adminCaller = createCaller(adminCtx)
		const operation = await adminCaller.operation.create({
			name: 'Journal Export Cross-Org Visibility Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const { userId: otherUserId, ctx: otherCtx } = await signUpAndAuthenticate()
		const otherOrg = await createOrganizationAs(otherCtx)
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: otherUserId,
			organizationId: otherOrg.id,
			role: 'EDITOR',
		})

		await logSystemEvent({
			operationId: operation.id,
			actorId: adminCtx.session?.user.id ?? '',
			code: 'OPERATION_PC_SESSION_STARTED',
			description: "Connexion à l'Opération.",
			visibility: 'ORGANIZATION',
		})

		const exportedByOther = await createCaller(otherCtx).logEntry.exportEntries({
			operationId: operation.id,
			format: 'csv',
		})
		expect(exportedByOther.some((e) => e.content === "Connexion à l'Opération.")).toBe(false)
	})

	it('writes its own JOURNAL_EXPORTED trace entry in the same call, carrying the announced format', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const adminCaller = createCaller(adminCtx)
		const operation = await adminCaller.operation.create({
			name: 'Journal Export Trace Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		await adminCaller.logEntry.exportEntries({ operationId: operation.id, format: 'xlsx' })

		const afterward = await adminCaller.logEntry.list({ operationId: operation.id })
		const trace = afterward.find((e) => e.code === 'JOURNAL_EXPORTED')
		expect(trace).toBeDefined()
		expect(trace?.kind).toBe('system')
		expect(trace?.content).toContain('XLSX')
		expect(trace?.authorName).toBe('Router Test User')
	})

	// The PDF export announces itself through the same door as
	// csv/xlsx: no separate mutation, no separate trace code, just a third
	// accepted `format`.
	it('accepts pdf as a format and traces it the same way as csv/xlsx', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const adminCaller = createCaller(adminCtx)
		const operation = await adminCaller.operation.create({
			name: 'Journal Export PDF Trace Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		await adminCaller.logEntry.exportEntries({ operationId: operation.id, format: 'pdf' })

		const afterward = await adminCaller.logEntry.list({ operationId: operation.id })
		const trace = afterward.find((e) => e.code === 'JOURNAL_EXPORTED')
		expect(trace).toBeDefined()
		expect(trace?.content).toContain('PDF')
	})
})
