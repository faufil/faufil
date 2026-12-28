import {
	assignments,
	db,
	eq,
	logEntries,
	operations,
	organizations,
	pool,
	positions,
} from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { sweepExpiredOperationHistory } from './history-retention'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from './testing/router-harness'

afterAll(async () => {
	await pool.end()
})

const DAY_MS = 24 * 60 * 60 * 1000

// Test-only shortcut past `operation.update`'s stamp-with-`new Date()`
// behaviour (as other retention tests do) — the sweep needs Operations closed
// well in the past, not at the instant the test runs.
async function closeOperationAt(operationId: string, closedAt: Date): Promise<void> {
	await db
		.update(operations)
		.set({ status: 'CLOSED', closedAt })
		.where(eq(operations.id, operationId))
}

describe('sweepExpiredOperationHistory', () => {
	it('anonymizes a CLOSED Operation past the 180-day default window, but not one at 179 days', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation: overdue, asset: overdueAsset } = await createOperationWithAssetAs(
			ctx,
			org.id,
		)
		const { operation: fresh, asset: freshAsset } = await createOperationWithAssetAs(ctx, org.id)

		const now = new Date()
		await closeOperationAt(overdue.id, new Date(now.getTime() - 181 * DAY_MS))
		await closeOperationAt(fresh.id, new Date(now.getTime() - 179 * DAY_MS))

		await db.insert(positions).values([
			{
				id: crypto.randomUUID(),
				operationId: overdue.id,
				userId,
				assetId: overdueAsset.id,
				lat: 48.0,
				lon: 2.0,
				accuracy: 5,
				capturedAt: new Date(now.getTime() - 181 * DAY_MS),
			},
			{
				id: crypto.randomUUID(),
				operationId: fresh.id,
				userId,
				assetId: freshAsset.id,
				lat: 48.1,
				lon: 2.1,
				accuracy: 5,
				capturedAt: new Date(now.getTime() - 179 * DAY_MS),
			},
		])

		const result = await sweepExpiredOperationHistory(now)
		// `scanned` counts every not-yet-anonymized CLOSED Operation in the whole
		// database (including ones from earlier tests still short of their own
		// window, like `fresh` below) — a floor, not an exact count, on a shared
		// dev database. `anonymized` only ever fires for Operations actually past
		// their cutoff, so it stays exact for the two this test controls.
		expect(result.scanned).toBeGreaterThanOrEqual(2)
		expect(result.anonymized).toBe(1)

		const [overduePosition] = await db
			.select()
			.from(positions)
			.where(eq(positions.operationId, overdue.id))
		expect(overduePosition.userId).toBeNull()
		// Position/asset/track survive untouched — only the person is stripped.
		expect(overduePosition.assetId).toBe(overdueAsset.id)
		expect(overduePosition.lat).toBe(48.0)

		const [freshPosition] = await db
			.select()
			.from(positions)
			.where(eq(positions.operationId, fresh.id))
		expect(freshPosition.userId).toBe(userId)

		const [overdueRow] = await db.select().from(operations).where(eq(operations.id, overdue.id))
		expect(overdueRow.historyAnonymizedAt).not.toBeNull()
		const [freshRow] = await db.select().from(operations).where(eq(operations.id, fresh.id))
		expect(freshRow.historyAnonymizedAt).toBeNull()
	})

	it("uses the owning Organization's custom retentionWindowDays instead of the 180-day default", async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		await db
			.update(organizations)
			.set({ retentionWindowDays: 30 })
			.where(eq(organizations.id, org.id))
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)

		const now = new Date()
		// Past the org's 30-day window, but nowhere near the 180-day default —
		// only a custom-window read explains anonymization here.
		await closeOperationAt(operation.id, new Date(now.getTime() - 31 * DAY_MS))
		await db.insert(assignments).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			assetId: asset.id,
			startedAt: new Date(now.getTime() - 31 * DAY_MS),
			endedAt: new Date(now.getTime() - 31 * DAY_MS),
		})

		const result = await sweepExpiredOperationHistory(now)
		expect(result.anonymized).toBe(1)

		const [row] = await db
			.select()
			.from(assignments)
			.where(eq(assignments.operationId, operation.id))
		expect(row.userId).toBeNull()
	})

	it('anonymizes Journal system entries but keeps manual entries and their authorLabel nominative', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)
		const now = new Date()
		await closeOperationAt(operation.id, new Date(now.getTime() - 181 * DAY_MS))

		await db.insert(logEntries).values([
			{
				id: crypto.randomUUID(),
				operationId: operation.id,
				authorId: userId,
				kind: 'system',
				content: 'User joined the Operation',
				visibility: 'OPERATION',
			},
			{
				id: crypto.randomUUID(),
				operationId: operation.id,
				authorId: userId,
				authorLabel: 'Narrator',
				kind: 'manual',
				content: 'Manual narrative entry',
				visibility: 'OPERATION',
			},
		])

		await sweepExpiredOperationHistory(now)

		const rows = await db.select().from(logEntries).where(eq(logEntries.operationId, operation.id))
		const systemEntry = rows.find((row) => row.kind === 'system')
		const manualEntry = rows.find((row) => row.kind === 'manual')
		expect(systemEntry?.authorId).toBeNull()
		expect(manualEntry?.authorId).toBe(userId)
		expect(manualEntry?.authorLabel).toBe('Narrator')
	})

	it('is idempotent: a second sweep never re-touches an Operation the first one already anonymized', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)
		const now = new Date()
		await closeOperationAt(operation.id, new Date(now.getTime() - 181 * DAY_MS))

		// Scoped to this one Operation rather than the aggregate scanned/anonymized
		// counts above — a shared dev database can carry other not-yet-due CLOSED
		// Operations left over from earlier tests, which `scanned` counts too (see
		// the comment on the first test in this file).
		await sweepExpiredOperationHistory(now)
		const [afterFirstSweep] = await db
			.select()
			.from(operations)
			.where(eq(operations.id, operation.id))
		expect(afterFirstSweep.historyAnonymizedAt).not.toBeNull()

		await sweepExpiredOperationHistory(now)
		const [afterSecondSweep] = await db
			.select()
			.from(operations)
			.where(eq(operations.id, operation.id))
		expect(afterSecondSweep.historyAnonymizedAt).toEqual(afterFirstSweep.historyAnonymizedAt)
	})

	it('never re-touches an already-anonymized Operation, even reopened and reclosed later (no retroaction)', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const now = new Date()
		await closeOperationAt(operation.id, new Date(now.getTime() - 181 * DAY_MS))
		await sweepExpiredOperationHistory(now)

		// A fresh, still-nominative row inserted after the sweep already stamped
		// historyAnonymizedAt — simulates a reopen (new Assignment) + reclose.
		await db.insert(assignments).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			assetId: asset.id,
			startedAt: now,
			endedAt: now,
		})
		await sweepExpiredOperationHistory(now)

		const [row] = await db
			.select()
			.from(assignments)
			.where(eq(assignments.operationId, operation.id))
		expect(row.userId).toBe(userId)
	})

	it('resets closedAt on reopen so a reopen-then-reclose restarts the window instead of anchoring to the stale first closure', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const now = new Date()

		// First closure, backdated well past the 180-day default window — if
		// `closedAt` stayed pinned here across the reopen below, the sweep at the
		// end of this test would wrongly anonymize the fresh Assignment.
		await closeOperationAt(operation.id, new Date(now.getTime() - 200 * DAY_MS))

		const reopened = await caller.operation.update({ id: operation.id, status: 'ACTIVE' })
		expect(reopened.closedAt).toBeNull()

		// Fresh, legitimately-nominative Assignment added while reopened.
		await db.insert(assignments).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			assetId: asset.id,
			startedAt: now,
			endedAt: now,
		})

		// Reclose — `closedAt` restamps to this second closure, not the first.
		const reclosed = await caller.operation.update({ id: operation.id, status: 'CLOSED' })
		expect(reclosed.closedAt).not.toBeNull()

		// Sweeping "now" (i.e. right after the second closure) must not anonymize:
		// with the pre-fix bug, the sweep would have read the stale 200-days-ago
		// `closedAt` from the first closure and anonymized immediately.
		await sweepExpiredOperationHistory(now)

		const [assignmentRow] = await db
			.select()
			.from(assignments)
			.where(eq(assignments.operationId, operation.id))
		expect(assignmentRow.userId).toBe(userId)
		const [operationRow] = await db
			.select()
			.from(operations)
			.where(eq(operations.id, operation.id))
		expect(operationRow.historyAnonymizedAt).toBeNull()
	})

	it('resets historyAnonymizedAt on reopen, so fresh nominative data added after a reopen is anonymized on the second window (mirror of the no-retroaction test above)', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const now = new Date()

		// First closure, backdated past the window, swept and anonymized —
		// `historyAnonymizedAt` is now stamped.
		await closeOperationAt(operation.id, new Date(now.getTime() - 181 * DAY_MS))
		await sweepExpiredOperationHistory(now)
		const [afterFirstSweep] = await db
			.select()
			.from(operations)
			.where(eq(operations.id, operation.id))
		expect(afterFirstSweep.historyAnonymizedAt).not.toBeNull()

		// Reopen through the real router (not the raw-SQL closeOperationAt
		// shortcut) — this is what resets historyAnonymizedAt alongside closedAt.
		const reopened = await caller.operation.update({ id: operation.id, status: 'ACTIVE' })
		expect(reopened.closedAt).toBeNull()
		const [afterReopen] = await db
			.select()
			.from(operations)
			.where(eq(operations.id, operation.id))
		expect(afterReopen.historyAnonymizedAt).toBeNull()

		// Fresh, legitimately-nominative Assignment added while reopened.
		await db.insert(assignments).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			assetId: asset.id,
			startedAt: now,
			endedAt: now,
		})

		// Reclose — closedAt restamps to this second closure.
		await caller.operation.update({ id: operation.id, status: 'CLOSED' })

		// Sweeping well past the *second* closure's window must anonymize the
		// fresh data this time — with the pre-fix bug, historyAnonymizedAt stayed
		// permanently set from the first sweep and `loadCandidates`'s `isNull`
		// filter excluded this Operation forever, regardless of closedAt.
		const wellPastSecondWindow = new Date(now.getTime() + 181 * DAY_MS)
		await sweepExpiredOperationHistory(wellPastSecondWindow)

		const [assignmentRow] = await db
			.select()
			.from(assignments)
			.where(eq(assignments.operationId, operation.id))
		expect(assignmentRow.userId).toBeNull()
	})

	it("replay.stateAt still works on an anonymized Operation's crew, with no name surfaced", async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const now = new Date()
		const startedAt = new Date(now.getTime() - 190 * DAY_MS)
		await db.insert(assignments).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			assetId: asset.id,
			startedAt,
			endedAt: null,
		})
		await closeOperationAt(operation.id, new Date(now.getTime() - 181 * DAY_MS))

		await sweepExpiredOperationHistory(now)

		const caller = createCaller(ctx)
		const state = await caller.replay.stateAt({ operationId: operation.id, at: now })
		// The Assignment row survives (History), but its `userId` is null after
		// anonymization — `stateAt`'s inner join on `users` simply drops it rather
		// than erroring, so replay keeps working without ever surfacing a name.
		expect(state.crew).toHaveLength(0)
	})
})
