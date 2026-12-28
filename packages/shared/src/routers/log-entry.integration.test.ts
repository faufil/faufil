import { and, db, eq, logEntries, operationMembers, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

import type { User } from 'better-auth'
import { realtimeEventBus } from '../realtime-events'
import { logSystemEvent } from '../system-journal'

afterAll(async () => {
	await pool.end()
})

describe('logEntry router', () => {
	it('create is gated Admin/Editor, refused for Member', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const adminCaller = createCaller(adminCtx)
		const operation = await adminCaller.operation.create({
			name: 'Journal Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const entry = await adminCaller.logEntry.create({
			operationId: operation.id,
			content: '14:32 — renforts envoyés au secteur nord.',
			visibility: 'OPERATION',
		})
		expect(entry.authorName).toBe('Router Test User')
		expect(entry.visibility).toBe('OPERATION')

		const { userId: memberUserId, ctx: memberCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: memberUserId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		await expect(
			createCaller(memberCtx).logEntry.create({
				operationId: operation.id,
				content: 'Je ne devrais pas pouvoir écrire ici.',
				visibility: 'OPERATION',
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it("list filters ORGANIZATION entries to the author's own Organization, OPERATION to everyone", async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const adminCaller = createCaller(adminCtx)
		const operation = await adminCaller.operation.create({
			name: 'Journal Visibility Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const operationEntry = await adminCaller.logEntry.create({
			operationId: operation.id,
			content: 'Entrée opération.',
			visibility: 'OPERATION',
		})
		const orgEntry = await adminCaller.logEntry.create({
			operationId: operation.id,
			content: 'Entrée protégée.',
			visibility: 'ORGANIZATION',
		})

		// A different Organization's Member on the same Operation — enough to
		// read (list has no role gate, only visibility), not enough to write.
		const { userId: otherUserId, ctx: otherCtx } = await signUpAndAuthenticate()
		const otherOrg = await createOrganizationAs(otherCtx)
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: otherUserId,
			organizationId: otherOrg.id,
			role: 'MEMBER',
		})

		const seenByOther = await createCaller(otherCtx).logEntry.list({ operationId: operation.id })
		expect(seenByOther.map((e) => e.id)).toContain(operationEntry.id)
		expect(seenByOther.map((e) => e.id)).not.toContain(orgEntry.id)

		const seenByAuthorOrg = await adminCaller.logEntry.list({ operationId: operation.id })
		expect(seenByAuthorOrg.map((e) => e.id)).toEqual(
			expect.arrayContaining([operationEntry.id, orgEntry.id]),
		)
	})

	it('rejects list from a caller with no membership at all (FORBIDDEN)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Journal Auth Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(strangerCtx).logEntry.list({ operationId: operation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('a self-promoted Operation Editor (not just Admin) can create an entry', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const adminCaller = createCaller(adminCtx)
		const operation = await adminCaller.operation.create({
			name: 'Journal Editor Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const { userId: editorUserId, ctx: editorCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: editorUserId,
			organizationId: org.id,
			role: 'EDITOR',
		})

		const entry = await createCaller(editorCtx).logEntry.create({
			operationId: operation.id,
			content: 'Écrit par un Éditeur.',
			visibility: 'ORGANIZATION',
		})
		expect(entry.authorId).toBe(editorUserId)
	})

	it("keeps an OPERATION entry visible after its author leaves the Operation (list doesn't inner-join it away)", async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const adminCaller = createCaller(adminCtx)
		const operation = await adminCaller.operation.create({
			name: 'Journal Departed Author Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const { userId: editorUserId, ctx: editorCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: editorUserId,
			organizationId: org.id,
			role: 'EDITOR',
		})

		const operationEntry = await createCaller(editorCtx).logEntry.create({
			operationId: operation.id,
			content: 'Entrée opération avant départ.',
			visibility: 'OPERATION',
		})
		const orgEntry = await createCaller(editorCtx).logEntry.create({
			operationId: operation.id,
			content: 'Entrée protégée avant départ.',
			visibility: 'ORGANIZATION',
		})

		await adminCaller.operationMember.remove({ operationId: operation.id, userId: editorUserId })

		const listed = await adminCaller.logEntry.list({ operationId: operation.id })
		expect(listed.map((e) => e.id)).toContain(operationEntry.id)
		expect(listed.map((e) => e.id)).not.toContain(orgEntry.id)
	})

	// `logSystemEvent` is the shared emission seam future
	// mutation call sites use; these three tests exercise it directly
	// (bypassing tRPC, same as the router file's own export) rather than
	// through a wired call site, since wiring itself is per-mutation follow-up
	// work, not part of the seam's own contract.
	it('logSystemEvent inserts a correctly-shaped system entry and delivers it live via subscribe', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const adminCaller = createCaller(adminCtx)
		const operation = await adminCaller.operation.create({
			name: 'Journal System Event Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const subscription = await adminCaller.logEntry.subscribe({ operationId: operation.id })
		const iterator = subscription[Symbol.asyncIterator]()
		const nextEvent = iterator.next()

		await logSystemEvent({
			operationId: operation.id,
			actorId: adminCtx.session?.user.id ?? '',
			code: 'ASSET_CREATED',
			description: 'Ambulance 1 créée.',
			visibility: 'OPERATION',
			targetType: 'asset',
			targetId: crypto.randomUUID(),
			targetLabel: 'Ambulance 1',
		})

		const { value: event } = await nextEvent
		await iterator.return?.()
		// ASSET_CREATED maps to level '1' (Low) via LOG_EVENT_CODE_LEVEL.
		expect(event).toMatchObject({
			type: 'logEntry.created',
			kind: 'system',
			code: 'ASSET_CREATED',
			level: '1',
			content: 'Ambulance 1 créée.',
			targetType: 'asset',
			targetLabel: 'Ambulance 1',
		})

		const [row] = (await adminCaller.logEntry.list({ operationId: operation.id })).filter(
			(e) => e.code === 'ASSET_CREATED',
		)
		expect(row).toMatchObject({ kind: 'system', level: '1', targetLabel: 'Ambulance 1' })
	})

	it('lets a manual entry carry an optional operator-chosen level, and leaves it null when omitted', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Journal Manual Level Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const withLevel = await caller.logEntry.create({
			operationId: operation.id,
			content: 'Contact au nord.',
			visibility: 'OPERATION',
			level: '4',
		})
		expect(withLevel).toMatchObject({ kind: 'manual', level: '4', content: 'Contact au nord.' })

		const withoutLevel = await caller.logEntry.create({
			operationId: operation.id,
			content: 'Note de routine.',
			visibility: 'OPERATION',
		})
		expect(withoutLevel.kind).toBe('manual')
		expect(withoutLevel.level).toBeNull()
	})

	it('subscribe delivers both manual and system entries, interleaved, to the same stream', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const adminCaller = createCaller(adminCtx)
		const operation = await adminCaller.operation.create({
			name: 'Journal Interleaved Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const subscription = await adminCaller.logEntry.subscribe({ operationId: operation.id })
		const iterator = subscription[Symbol.asyncIterator]()

		const firstEventPromise = iterator.next()
		await adminCaller.logEntry.create({
			operationId: operation.id,
			content: 'Narration manuelle.',
			visibility: 'OPERATION',
		})
		const first = await firstEventPromise
		expect(first.value).toMatchObject({ type: 'logEntry.created', kind: 'manual' })

		const secondEventPromise = iterator.next()
		await logSystemEvent({
			operationId: operation.id,
			actorId: adminCtx.session?.user.id ?? '',
			code: 'MESSAGE_SENT',
			description: 'Message envoyé.',
			visibility: 'OPERATION',
		})
		const second = await secondEventPromise
		await iterator.return?.()
		expect(second.value).toMatchObject({ type: 'logEntry.created', kind: 'system' })
	})

	it('does NOT deliver an ORGANIZATION-scoped system entry to a different Organization, only to the acting one', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const adminCaller = createCaller(adminCtx)
		const operation = await adminCaller.operation.create({
			name: 'Journal System Event Visibility Test Op',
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
			role: 'MEMBER',
		})

		const subscription = await createCaller(otherCtx).logEntry.subscribe({
			operationId: operation.id,
		})
		const iterator = subscription[Symbol.asyncIterator]()

		// `.next()` before the trigger, same reasoning as
		// `broadcast.subscribeMine`'s own negative test — emission is
		// synchronous/in-process, so a `.next()` issued after the emit would
		// register too late and pass regardless of whether filtering works.
		const pendingNext = iterator.next()
		await logSystemEvent({
			operationId: operation.id,
			actorId: adminCtx.session?.user.id ?? '',
			code: 'OPERATION_PC_SESSION_STARTED',
			description: "Connexion à l'Opération.",
			visibility: 'ORGANIZATION',
		})
		const timedOut = Symbol('timed out')
		const raced = await Promise.race([
			pendingNext,
			new Promise((resolve) => setTimeout(() => resolve(timedOut), 500)),
		])
		expect(raced).toBe(timedOut)

		await logSystemEvent({
			operationId: operation.id,
			actorId: otherUserId,
			code: 'OPERATION_PC_SESSION_STARTED',
			description: "Connexion à l'Opération (autre organisation).",
			visibility: 'ORGANIZATION',
		})
		const own = await pendingNext
		await iterator.return?.()
		expect(own.done).toBe(false)
		expect(own.value).toMatchObject({ authorId: otherUserId })
	})

	it("keeps a system entry's targetLabel intact after its target Asset is hard-deleted", async () => {
		const { ctx: adminCtx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const adminCaller = createCaller(adminCtx)
		const { operation, asset } = await createOperationWithAssetAs(adminCtx, org.id)
		void userId

		await logSystemEvent({
			operationId: operation.id,
			actorId: adminCtx.session?.user.id ?? '',
			code: 'ASSET_DELETED',
			description: `${asset.name} supprimée.`,
			visibility: 'OPERATION',
			targetType: 'asset',
			targetId: asset.id,
			targetLabel: asset.name,
		})

		await adminCaller.asset.delete({ id: asset.id })

		const listed = await adminCaller.logEntry.list({ operationId: operation.id })
		const entry = listed.find((e) => e.code === 'ASSET_DELETED')
		expect(entry).toMatchObject({ targetId: asset.id, targetLabel: asset.name })
	})

	it('does not reject before the first yield when the caller was never a member of the Operation (misleading CORS symptom)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const adminCaller = createCaller(adminCtx)
		const operation = await adminCaller.operation.create({
			name: 'Journal Non-Member Subscribe Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		// No `operationMembers` row at all for this caller/operationId — the
		// exact case of the bug: `requireOperationMember` would previously
		// throw FORBIDDEN before the subscription's first `yield`, which
		// browsers surface as a generic (and misleading) CORS failure.
		const { ctx: strangerCtx } = await signUpAndAuthenticate()

		const subscription = await createCaller(strangerCtx).logEntry.subscribe({
			operationId: operation.id,
		})
		const iterator = subscription[Symbol.asyncIterator]()

		const pendingNext = iterator.next()
		await logSystemEvent({
			operationId: operation.id,
			actorId: adminCtx.session?.user.id ?? '',
			code: 'OPERATION_PC_SESSION_STARTED',
			description: "Connexion à l'Opération.",
			visibility: 'OPERATION',
		})

		const timedOut = Symbol('timed out')
		const raced = await Promise.race([
			pendingNext,
			new Promise((resolve) => setTimeout(() => resolve(timedOut), 500)),
		])
		// Times out rather than rejecting: the connection stays open and simply
		// never yields anything for a non-member, same fail-silent behavior the
		// loop already gives a viewer who *stops* being a member mid-stream.
		expect(raced).toBe(timedOut)

		// Not `await`ed: the generator is suspended inside `for await (...
		// realtimeEventBus.iterate('event'))`, mid-`continue` after skipping the
		// event above — an async generator can't act on a queued `.return()`
		// until its own currently-pending internal await next settles (i.e.
		// another bus event arrives), which nothing here guarantees. Awaiting it
		// hung this test indefinitely; best-effort cleanup is enough here.
		void iterator.return?.()
	})

	// server-side filters on `list`, so the Journal panel's ergonomics
	// don't depend on the client fishing inside an already-saturated 200-row
	// window (see the ticket's own `FIELD_DEVICE_HEARTBEAT` motivation).
	describe('list filters', () => {
		it('an empty filter object behaves exactly like no filter at all', async () => {
			const { ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const caller = createCaller(ctx)
			const operation = await caller.operation.create({
				name: 'Journal Filter No-op Test Op',
				owningOrganizationId: org.id,
				type: 'REAL',
			})
			await caller.logEntry.create({
				operationId: operation.id,
				content: 'Une entrée.',
				visibility: 'OPERATION',
			})

			const withoutFilter = await caller.logEntry.list({ operationId: operation.id })
			const withEmptyFilter = await caller.logEntry.list({
				operationId: operation.id,
				filter: {},
			})
			expect(withEmptyFilter.map((e) => e.id)).toEqual(withoutFilter.map((e) => e.id))
		})

		it('kinds filter narrows to only manual or only system entries', async () => {
			const { ctx: adminCtx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(adminCtx)
			const adminCaller = createCaller(adminCtx)
			const operation = await adminCaller.operation.create({
				name: 'Journal Filter Kinds Test Op',
				owningOrganizationId: org.id,
				type: 'REAL',
			})

			const manualEntry = await adminCaller.logEntry.create({
				operationId: operation.id,
				content: 'Manuelle.',
				visibility: 'OPERATION',
			})
			await logSystemEvent({
				operationId: operation.id,
				actorId: adminCtx.session?.user.id ?? '',
				code: 'ASSET_CREATED',
				description: 'Système.',
				visibility: 'OPERATION',
			})

			const manualOnly = await adminCaller.logEntry.list({
				operationId: operation.id,
				filter: { kinds: ['manual'] },
			})
			expect(manualOnly.map((e) => e.id)).toEqual([manualEntry.id])

			const systemOnly = await adminCaller.logEntry.list({
				operationId: operation.id,
				filter: { kinds: ['system'] },
			})
			expect(systemOnly.map((e) => e.kind)).toEqual(['system'])
			expect(systemOnly.map((e) => e.id)).not.toContain(manualEntry.id)
		})

		it('levels filter, combined with includeNoLevel, includes level-less entries only when asked', async () => {
			const { ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const caller = createCaller(ctx)
			const operation = await caller.operation.create({
				name: 'Journal Filter Levels Test Op',
				owningOrganizationId: org.id,
				type: 'REAL',
			})

			const leveled = await caller.logEntry.create({
				operationId: operation.id,
				content: 'Avec niveau.',
				visibility: 'OPERATION',
				level: '4',
			})
			const unleveled = await caller.logEntry.create({
				operationId: operation.id,
				content: 'Sans niveau.',
				visibility: 'OPERATION',
			})

			const withoutNoLevel = await caller.logEntry.list({
				operationId: operation.id,
				filter: { levels: ['4'] },
			})
			expect(withoutNoLevel.map((e) => e.id)).toEqual([leveled.id])

			const withNoLevel = await caller.logEntry.list({
				operationId: operation.id,
				filter: { levels: ['4'], includeNoLevel: true },
			})
			expect(withNoLevel.map((e) => e.id).sort()).toEqual([leveled.id, unleveled.id].sort())
		})

		it('targetTypes filter, combined with includeNoTarget, includes target-less entries only when asked', async () => {
			const { ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const caller = createCaller(ctx)
			const operation = await caller.operation.create({
				name: 'Journal Filter TargetTypes Test Op',
				owningOrganizationId: org.id,
				type: 'REAL',
			})

			const manualEntry = await caller.logEntry.create({
				operationId: operation.id,
				content: 'Manuelle, sans cible.',
				visibility: 'OPERATION',
			})
			await logSystemEvent({
				operationId: operation.id,
				actorId: ctx.session?.user.id ?? '',
				code: 'ASSET_CREATED',
				description: 'Ambulance créée.',
				visibility: 'OPERATION',
				targetType: 'asset',
				targetId: crypto.randomUUID(),
				targetLabel: 'Ambulance 1',
			})

			const targetOnly = await caller.logEntry.list({
				operationId: operation.id,
				filter: { targetTypes: ['asset'] },
			})
			expect(targetOnly.map((e) => e.targetType)).toEqual(['asset'])

			const withNoTarget = await caller.logEntry.list({
				operationId: operation.id,
				filter: { targetTypes: ['asset'], includeNoTarget: true },
			})
			expect(withNoTarget.map((e) => e.id)).toEqual(expect.arrayContaining([manualEntry.id]))
			expect(withNoTarget).toHaveLength(2)
		})

		it('q filters case-insensitively across content and targetLabel', async () => {
			const { ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const caller = createCaller(ctx)
			const operation = await caller.operation.create({
				name: 'Journal Filter Q Test Op',
				owningOrganizationId: org.id,
				type: 'REAL',
			})

			const byContent = await caller.logEntry.create({
				operationId: operation.id,
				content: 'Ambulance en route vers le poste.',
				visibility: 'OPERATION',
			})
			await logSystemEvent({
				operationId: operation.id,
				actorId: ctx.session?.user.id ?? '',
				code: 'POI_CREATED',
				description: 'POI créé.',
				visibility: 'OPERATION',
				targetType: 'poi',
				targetId: crypto.randomUUID(),
				targetLabel: 'Poste de secours Nord',
			})

			const byContentMatch = await caller.logEntry.list({
				operationId: operation.id,
				filter: { q: 'AMBULANCE' },
			})
			expect(byContentMatch.map((e) => e.id)).toEqual([byContent.id])

			const byTargetLabelMatch = await caller.logEntry.list({
				operationId: operation.id,
				filter: { q: 'secours' },
			})
			expect(byTargetLabelMatch.map((e) => e.targetLabel)).toEqual(['Poste de secours Nord'])

			const noMatch = await caller.logEntry.list({
				operationId: operation.id,
				filter: { q: 'incendie' },
			})
			expect(noMatch).toHaveLength(0)
		})

		it('from/to over the wire — ISO strings coerce and narrow to the window', async () => {
			const { ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const caller = createCaller(ctx)
			const operation = await caller.operation.create({
				name: 'Journal Filter Interval Test Op',
				owningOrganizationId: org.id,
				type: 'REAL',
			})

			const before = await caller.logEntry.create({
				operationId: operation.id,
				content: 'Avant la fenêtre.',
				visibility: 'OPERATION',
			})
			await new Promise((resolve) => setTimeout(resolve, 20))
			const inside = await caller.logEntry.create({
				operationId: operation.id,
				content: 'Dans la fenêtre.',
				visibility: 'OPERATION',
			})
			await new Promise((resolve) => setTimeout(resolve, 20))
			const after = await caller.logEntry.create({
				operationId: operation.id,
				content: 'Après la fenêtre.',
				visibility: 'OPERATION',
			})
			const midpoint = (a: Date, b: Date) => new Date((a.getTime() + b.getTime()) / 2) // DB clock
			const windowStart = midpoint(before.createdAt, inside.createdAt)
			const windowEnd = midpoint(inside.createdAt, after.createdAt)

			// A real HTTP client sends an ISO string, not a `Date` instance
			// (no data transformer on this package's tRPC).
			// Casting exercises the same coercion path a browser request would
			// hit — same idiom as `position.listHistory`'s own coercion regression
			// test above.
			const filter = {
				from: windowStart.toISOString() as unknown as Date,
				to: windowEnd.toISOString() as unknown as Date,
			}
			const result = await caller.logEntry.list({ operationId: operation.id, filter })
			expect(result.map((e) => e.id)).toEqual([inside.id])
			expect(result.map((e) => e.id)).not.toContain(before.id)
			expect(result.map((e) => e.id)).not.toContain(after.id)
		})

		it('a filter narrows visibility further but never widens it — q cannot surface an ORGANIZATION entry to an outsider', async () => {
			const { ctx: adminCtx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(adminCtx)
			const adminCaller = createCaller(adminCtx)
			const operation = await adminCaller.operation.create({
				name: 'Journal Filter Visibility Test Op',
				owningOrganizationId: org.id,
				type: 'REAL',
			})

			const orgEntry = await adminCaller.logEntry.create({
				operationId: operation.id,
				content: 'Confidentiel: repli sur la base arrière.',
				visibility: 'ORGANIZATION',
			})

			const { userId: otherUserId, ctx: otherCtx } = await signUpAndAuthenticate()
			const otherOrg = await createOrganizationAs(otherCtx)
			await db.insert(operationMembers).values({
				id: crypto.randomUUID(),
				operationId: operation.id,
				userId: otherUserId,
				organizationId: otherOrg.id,
				role: 'MEMBER',
			})

			const seenByOutsider = await createCaller(otherCtx).logEntry.list({
				operationId: operation.id,
				filter: { q: 'confidentiel' },
			})
			expect(seenByOutsider.map((e) => e.id)).not.toContain(orgEntry.id)

			const seenByAuthorOrg = await adminCaller.logEntry.list({
				operationId: operation.id,
				filter: { q: 'confidentiel' },
			})
			expect(seenByAuthorOrg.map((e) => e.id)).toContain(orgEntry.id)
		})

		it('filters apply in SQL before the limit(200) — an old manual entry survives under 200+ recent system entries', async () => {
			const { ctx: adminCtx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(adminCtx)
			const adminCaller = createCaller(adminCtx)
			const operation = await adminCaller.operation.create({
				name: 'Journal Filter Saturation Test Op',
				owningOrganizationId: org.id,
				type: 'REAL',
			})

			const base = Date.now() - 10 * 60_000
			const manual = await adminCaller.logEntry.create({
				operationId: operation.id,
				content: 'Note manuelle ancienne, avant la saturation de battements.',
				visibility: 'OPERATION',
			})
			// Backdate it under the flood of heartbeats inserted below — mirrors
			// `FIELD_DEVICE_HEARTBEAT` writing one `system` entry per device per
			// beat (packages/shared's field.ts), the exact scenario this test exists
			// for: a naive "fetch 200, then filter" would never see this row.
			await db
				.update(logEntries)
				.set({ createdAt: new Date(base) })
				.where(eq(logEntries.id, manual.id))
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
					createdAt: new Date(base + (i + 1) * 1000),
				})),
			)

			const unfiltered = await adminCaller.logEntry.list({ operationId: operation.id })
			expect(unfiltered).toHaveLength(200)
			expect(unfiltered.map((e) => e.id)).not.toContain(manual.id)

			const filtered = await adminCaller.logEntry.list({
				operationId: operation.id,
				filter: { kinds: ['manual'] },
			})
			expect(filtered.map((e) => e.id)).toEqual([manual.id])
		})
	})
})
