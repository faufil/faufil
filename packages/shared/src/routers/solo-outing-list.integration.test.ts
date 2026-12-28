import { assetPositions, db, eq, operationMembers, pool, soloOutings } from '@faufil/db'
import { generateId } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { createCaller, signUpAndAuthenticate } from '../testing/router-harness'
import { setUpSoloOuting, startOuting } from '../testing/solo-outing-fixture'

afterAll(async () => {
	await pool.end()
})

const MINUTE = 60_000

// The Responsables d'alerte see the Sorties en solo in progress, with
// the names the App Terrain's Alertes tab shows.
async function setUp() {
	const s = await setUpSoloOuting()
	const [org] = await db
		.select({ organizationId: operationMembers.organizationId })
		.from(operationMembers)
		.where(eq(operationMembers.userId, s.userId))
	async function addMember(role: 'EDITOR' | 'MEMBER' | 'OBSERVER') {
		const { userId, ctx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: generateId(),
			operationId: s.operation.id,
			userId,
			organizationId: org?.organizationId ?? '',
			role,
		})
		return { userId, caller: createCaller(ctx) }
	}
	const responder = await addMember('MEMBER')
	await s.admin.operation.setAlertResponders({
		operationId: s.operation.id,
		userIds: [responder.userId],
	})
	return { ...s, responder, addMember }
}

describe('soloOuting.listActive', () => {
	it('is read by an Admin, an Éditeur and a Responsable Membre, with the names', async () => {
		const s = await setUp()
		const outing = await startOuting(s)
		const editor = await s.addMember('EDITOR')

		for (const caller of [s.admin, editor.caller, s.responder.caller]) {
			const rows = await caller.soloOuting.listActive({ operationId: s.operation.id })
			expect(rows.map((row) => row.id)).toEqual([outing.id])
			expect(rows[0]).toMatchObject({
				assetName: s.asset.name,
				checkInDueAt: outing.nextCheckInDueAt,
				lastLat: null,
				lastLon: null,
			})
			expect(rows[0]?.userName).toBeTruthy()
		}
	})

	it('refuses a Membre who is not Responsable and an Observateur', async () => {
		const s = await setUp()
		await startOuting(s)
		const observer = await s.addMember('OBSERVER')
		for (const caller of [s.crew, observer.caller]) {
			await expect(
				caller.soloOuting.listActive({ operationId: s.operation.id }),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })
		}
	})

	it('stops answering a Responsable once removed from the Responsables', async () => {
		const s = await setUp()
		await startOuting(s)
		await s.admin.operation.setAlertResponders({ operationId: s.operation.id, userIds: [] })
		await expect(
			s.responder.caller.soloOuting.listActive({ operationId: s.operation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it("never returns another Operation's Sortie, nor an ended one", async () => {
		const s = await setUp()
		const other = await setUpSoloOuting()
		await startOuting(other)
		const outing = await startOuting(s)
		expect(
			(await s.responder.caller.soloOuting.listActive({ operationId: s.operation.id })).map(
				(row) => row.id,
			),
		).toEqual([outing.id])

		await s.crew.soloOuting.end({ id: outing.id })
		expect(await s.responder.caller.soloOuting.listActive({ operationId: s.operation.id })).toEqual(
			[],
		)
	})

	it('keeps the Moyen name once the account is deleted', async () => {
		const s = await setUp()
		const outing = await startOuting(s)
		await db.update(soloOutings).set({ userId: null }).where(eq(soloOutings.id, outing.id))
		const [row] = await s.responder.caller.soloOuting.listActive({ operationId: s.operation.id })
		expect(row).toMatchObject({ userName: null, assetName: s.asset.name })
	})

	it('pushes the deadline back to an announced absence, and gives the last position', async () => {
		const s = await setUp()
		const outing = await startOuting(s)
		const absence = await s.crew.soloOuting.announceNoNetwork({
			id: outing.id,
			durationMinutes: 120,
		})
		await db.insert(assetPositions).values({
			assetId: s.asset.id,
			operationId: s.operation.id,
			lat: 44.8,
			lon: 5.5,
			lastCapturedAt: new Date(),
		})
		const [row] = await s.responder.caller.soloOuting.listActive({ operationId: s.operation.id })
		expect(row?.noNetworkUntil).toEqual(absence.noNetworkUntil)
		expect(row?.checkInDueAt).toEqual(absence.noNetworkUntil)
		expect(row).toMatchObject({ lastLat: 44.8, lastLon: 5.5 })
		expect((row?.checkInDueAt.getTime() ?? 0) - outing.startedAt.getTime()).toBeGreaterThanOrEqual(
			119 * MINUTE,
		)
	})
})
