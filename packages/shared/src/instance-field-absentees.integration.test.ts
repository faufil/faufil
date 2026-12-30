import {
	agents,
	assignments,
	db,
	eq,
	instanceManagers,
	operationMembers,
	operations,
	pool,
	users,
} from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from './testing/router-harness'

afterAll(async () => {
	await pool.end()
})

type Status = 'PREPARING' | 'ACTIVE' | 'CLOSED'

describe('instanceAdmin.searchFieldAbsentees', () => {
	// One manager, owning every Operation; each searched person gets a name carrying this
	// test's suffix so the instance-wide search only finds them.
	async function setup() {
		const manager = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId: manager.userId })
		const org = await createOrganizationAs(manager.ctx)
		const suffix = crypto.randomUUID().slice(0, 8)
		const caller = createCaller(manager.ctx)

		async function operation(status: Status, name: string) {
			const { operation, asset } = await createOperationWithAssetAs(manager.ctx, org.id)
			await db.update(operations).set({ status, name }).where(eq(operations.id, operation.id))
			return { id: operation.id, assetId: asset.id }
		}
		async function person(label: string) {
			const { userId } = await signUpAndAuthenticate()
			const name = `${label} ${suffix}`
			await db.update(users).set({ name }).where(eq(users.id, userId))
			return { userId, name }
		}
		async function join(userId: string, operationId: string, role: 'OBSERVER' | 'ADMIN') {
			await db
				.insert(operationMembers)
				.values({ id: crypto.randomUUID(), operationId, userId, role })
		}
		return { caller, suffix, operation, person, join }
	}

	it('gives the first reason that applies, with the Operation it is about', async () => {
		const { caller, suffix, operation, person, join } = await setup()
		const open = await operation('ACTIVE', 'Veille du massif')
		const preparing = await operation('PREPARING', 'Trail en préparation')
		const closed = await operation('CLOSED', 'Trail clôturé')

		const observer = await person('Observateur')
		await join(observer.userId, open.id, 'OBSERVER')
		// An open Operation comes before one in preparation.
		await join(observer.userId, preparing.id, 'ADMIN')
		const noAsset = await person('Sans Moyen')
		await join(noAsset.userId, open.id, 'ADMIN')
		await join(noAsset.userId, closed.id, 'ADMIN')
		const waiting = await person('En attente')
		await join(waiting.userId, preparing.id, 'ADMIN')
		await join(waiting.userId, closed.id, 'ADMIN')
		const done = await person('Fini')
		await join(done.userId, closed.id, 'ADMIN')
		const nobody = await person('Personne')

		const rows = await caller.instanceAdmin.searchFieldAbsentees({ q: suffix })
		const byUser = new Map(rows.map((row) => [row.userId, row]))
		expect(byUser.get(observer.userId)).toMatchObject({
			reason: 'observerWithoutAsset',
			operation: { id: open.id, name: 'Veille du massif' },
		})
		expect(byUser.get(noAsset.userId)).toMatchObject({
			reason: 'noAsset',
			operation: { id: open.id },
		})
		expect(byUser.get(waiting.userId)).toMatchObject({
			reason: 'operationPreparing',
			operation: { id: preparing.id, name: 'Trail en préparation' },
		})
		expect(byUser.get(done.userId)).toMatchObject({
			reason: 'operationClosed',
			operation: { id: closed.id, name: 'Trail clôturé' },
		})
		expect(byUser.get(nobody.userId)).toMatchObject({
			name: nobody.name,
			reason: 'noOperation',
			operation: null,
		})
	})

	it('leaves out an account with a Tracker in service and an Agent, and finds by e-mail', async () => {
		const { caller, suffix, operation, person, join } = await setup()
		const open = await operation('ACTIVE', 'Opération ouverte')
		const tracked = await person('Suivi')
		await join(tracked.userId, open.id, 'ADMIN')
		await db.insert(assignments).values({
			id: crypto.randomUUID(),
			operationId: open.id,
			assetId: open.assetId,
			userId: tracked.userId,
		})
		const agent = await person('Agent')
		await db.insert(agents).values({ userId: agent.userId })
		const lonely = await person('Seul')

		const rows = await caller.instanceAdmin.searchFieldAbsentees({ q: suffix })
		expect(rows.map((row) => row.userId)).toEqual([lonely.userId])

		const [lonelyUser] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, lonely.userId))
		const byEmail = await caller.instanceAdmin.searchFieldAbsentees({
			q: lonelyUser?.email.slice(0, 20) ?? '',
		})
		expect(byEmail.map((row) => row.userId)).toEqual([lonely.userId])
	})

	it('lists five accounts at most', async () => {
		const { caller, suffix, person } = await setup()
		for (const label of ['A', 'B', 'C', 'D', 'E', 'F']) await person(label)
		expect(await caller.instanceAdmin.searchFieldAbsentees({ q: suffix })).toHaveLength(5)
	})

	it('refuses a search under three characters and a caller who is not Instance Manager', async () => {
		const { caller, suffix } = await setup()
		await expect(caller.instanceAdmin.searchFieldAbsentees({ q: 'ab' })).rejects.toMatchObject({
			code: 'BAD_REQUEST',
		})
		const stranger = await signUpAndAuthenticate()
		await expect(
			createCaller(stranger.ctx).instanceAdmin.searchFieldAbsentees({ q: suffix }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})
})
