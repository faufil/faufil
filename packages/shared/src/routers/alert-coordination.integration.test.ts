import { and, db, eq, operationMembers, pool } from '@faufil/db'
import { generateId } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { type RealtimeEvent, emitTourChanged } from '../realtime-events'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	nextEventOfType,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// The App Coordination's Alertes, for each role: Admin/Éditeur and the
// Responsables d'alerte read them and get them live, whatever their role; a Membre who is
// not a Responsable and an Observateur get neither.
async function setUp() {
	const { ctx: adminCtx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(adminCtx)
	const { operation, asset } = await createOperationWithAssetAs(adminCtx, org.id)
	const admin = createCaller(adminCtx)
	await admin.operation.update({ id: operation.id, status: 'ACTIVE' })

	async function addMember(role: 'EDITOR' | 'MEMBER' | 'OBSERVER') {
		const { userId, ctx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: generateId(),
			operationId: operation.id,
			userId,
			organizationId: org.id,
			role,
		})
		return { userId, ctx, caller: createCaller(ctx) }
	}

	const crew = await addMember('MEMBER')
	await admin.assignment.assign({
		operationId: operation.id,
		userId: crew.userId,
		assetId: asset.id,
	})
	const responder = await addMember('MEMBER')
	await admin.operation.setAlertResponders({
		operationId: operation.id,
		userIds: [responder.userId],
	})
	return { admin, adminCtx, operation, crew, responder, addMember }
}

// The PC channel's events up to a `tour.changed` sent after the Alerte's change: an
// `alert.changed` the caller may read always arrives before it, on the same bus.
async function pcEventsUntilSentinel(
	ctx: Parameters<typeof createCaller>[0],
	operationId: string,
	trigger: () => Promise<unknown>,
): Promise<RealtimeEvent['type'][]> {
	const subscription = await createCaller(ctx).realtime.subscribe({ operationId })
	const iterator = subscription[Symbol.asyncIterator]()
	const seen: RealtimeEvent['type'][] = []
	const collected = (async () => {
		while (true) {
			const { value, done } = await iterator.next()
			if (done || !value) return
			seen.push(value.type)
			if (value.type === 'tour.changed') return
		}
	})()
	await trigger()
	emitTourChanged(operationId)
	await collected
	await iterator.return?.()
	return seen
}

describe('alert.listForOperation by role', () => {
	it('is read by an Admin, an Éditeur and a Responsable who is Membre', async () => {
		const { admin, operation, crew, responder, addMember } = await setUp()
		const editor = await addMember('EDITOR')
		const alert = await crew.caller.alert.raiseSos({ operationId: operation.id })

		for (const caller of [admin, editor.caller, responder.caller]) {
			const list = await caller.alert.listForOperation({ operationId: operation.id })
			expect(list.map((row) => row.id)).toEqual([alert.id])
		}
	})

	it('is refused to a Membre who is not a Responsable and to an Observateur', async () => {
		const { operation, crew, addMember } = await setUp()
		const observer = await addMember('OBSERVER')
		await crew.caller.alert.raiseSos({ operationId: operation.id })

		for (const caller of [crew.caller, observer.caller]) {
			await expect(
				caller.alert.listForOperation({ operationId: operation.id }),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })
		}
	})

	it('is refused to a Responsable once removed from the list', async () => {
		const { admin, operation, responder } = await setUp()
		await admin.operation.setAlertResponders({ operationId: operation.id, userIds: [] })

		await expect(
			responder.caller.alert.listForOperation({ operationId: operation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})
})

describe('realtime.subscribe and alert.changed by role', () => {
	it('hands a Responsable who is Membre the SOS live', async () => {
		const { operation, crew, responder } = await setUp()
		const subscription = await createCaller(responder.ctx).realtime.subscribe({
			operationId: operation.id,
		})
		const iterator = subscription[Symbol.asyncIterator]()
		const next = nextEventOfType(iterator, 'alert.changed')

		const alert = await crew.caller.alert.raiseSos({ operationId: operation.id })

		expect((await next).alert).toMatchObject({ id: alert.id, state: 'open' })
		await iterator.return?.()
	})

	it('hands it to an Admin and an Éditeur', async () => {
		const { adminCtx, operation, crew, addMember } = await setUp()
		const editor = await addMember('EDITOR')
		for (const ctx of [adminCtx, editor.ctx]) {
			// Raised then lifted: each pass changes an Alerte, a SOS already open would not.
			const seen = await pcEventsUntilSentinel(ctx, operation.id, async () => {
				const sos = await crew.caller.alert.raiseSos({ operationId: operation.id })
				await crew.caller.alert.lift({ id: sos.id })
			})
			expect(seen).toContain('alert.changed')
		}
	})

	it('stops handing it to an Éditeur who became Membre, subscription still open', async () => {
		const { operation, crew, addMember } = await setUp()
		const editor = await addMember('EDITOR')
		const seen = await pcEventsUntilSentinel(editor.ctx, operation.id, async () => {
			await db
				.update(operationMembers)
				.set({ role: 'MEMBER' })
				.where(
					and(
						eq(operationMembers.operationId, operation.id),
						eq(operationMembers.userId, editor.userId),
					),
				)
			await crew.caller.alert.raiseSos({ operationId: operation.id })
		})
		expect(seen).not.toContain('alert.changed')
	})

	it('hands nothing to a Membre who is not a Responsable, nor to an Observateur', async () => {
		const { operation, crew, addMember } = await setUp()
		const member = await addMember('MEMBER')
		const observer = await addMember('OBSERVER')

		for (const { ctx } of [member, observer]) {
			const seen = await pcEventsUntilSentinel(ctx, operation.id, () =>
				crew.caller.alert.raiseSos({ operationId: operation.id }),
			)
			expect(seen).not.toContain('alert.changed')
			expect(seen).toContain('tour.changed')
		}
	})

	it('stops handing it to a Responsable removed from the list, subscription still open', async () => {
		const { admin, operation, crew, responder } = await setUp()
		const seen = await pcEventsUntilSentinel(responder.ctx, operation.id, async () => {
			await admin.operation.setAlertResponders({ operationId: operation.id, userIds: [] })
			await crew.caller.alert.raiseSos({ operationId: operation.id })
		})
		expect(seen).not.toContain('alert.changed')
	})
})

describe('acting on an Alerte as a Responsable who is Membre', () => {
	it('takes it in charge and lifts it', async () => {
		const { operation, crew, responder } = await setUp()
		const alert = await crew.caller.alert.raiseSos({ operationId: operation.id })

		expect(await responder.caller.alert.acknowledge({ id: alert.id })).toMatchObject({
			state: 'acknowledged',
			acknowledgedBy: responder.userId,
		})
		expect(await responder.caller.alert.lift({ id: alert.id })).toMatchObject({
			state: 'closed',
			closeReason: 'lifted',
		})
	})
})
