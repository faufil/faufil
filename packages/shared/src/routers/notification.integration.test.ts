import { and, db, desc, eq, logEntries, operationMembers, pool, positions } from '@faufil/db'
import { type LogEntryEventCode, generateId } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultPoiTypeId,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'
import type { Context } from '../trpc-context'

afterAll(async () => {
	await pool.end()
})

// Some writers log without awaiting (a Message): wait for the entry.
async function lastEntryId(operationId: string, code: LogEntryEventCode): Promise<string> {
	const row = await waitFor(async () => {
		const [found] = await db
			.select({ id: logEntries.id })
			.from(logEntries)
			.where(and(eq(logEntries.operationId, operationId), eq(logEntries.code, code)))
			.orderBy(desc(logEntries.createdAt))
			.limit(1)
		return found
	})
	return row.id
}

// A crew member on the Moyen, a Responsable d'alerte, and a member who is neither.
async function setUp() {
	const { ctx: adminCtx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(adminCtx)
	const { operation, asset } = await createOperationWithAssetAs(adminCtx, org.id)
	const admin = createCaller(adminCtx)
	await admin.operation.update({ id: operation.id, status: 'ACTIVE' })

	async function addMember() {
		const { userId, ctx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: generateId(),
			operationId: operation.id,
			userId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		return { userId, ctx, caller: createCaller(ctx) }
	}

	const crew = await addMember()
	await admin.assignment.assign({
		operationId: operation.id,
		userId: crew.userId,
		assetId: asset.id,
	})
	const responder = await addMember()
	await admin.operation.setAlertResponders({
		operationId: operation.id,
		userIds: [responder.userId],
	})
	const bystander = await addMember()
	return { adminCtx, admin, org, operation, asset, crew, responder, bystander }
}

// A reading of `userId` a minute ago, on `assetId`.
async function placeAt(f: { operationId: string; assetId: string; userId: string }, lat: number) {
	await db.insert(positions).values({
		id: generateId(),
		operationId: f.operationId,
		assetId: f.assetId,
		userId: f.userId,
		lat,
		lon: 2.35,
		accuracy: 5,
		capturedAt: new Date(Date.now() - 60_000),
	})
}

describe('notification.content', () => {
	it('names the person of a SOS for a Responsable, with the distance from them', async () => {
		const { operation, asset, crew, responder } = await setUp()
		await placeAt({ operationId: operation.id, assetId: asset.id, userId: crew.userId }, 45)
		await crew.caller.alert.raiseSos({ operationId: operation.id })
		await placeAt({ operationId: operation.id, assetId: asset.id, userId: responder.userId }, 45.01)
		const logEntryId = await lastEntryId(operation.id, 'ALERT_RAISED')

		const content = await responder.caller.notification.content({ logEntryId })
		expect(content).toMatchObject({
			kind: 'alert',
			event: 'raised',
			state: 'open',
			cause: 'sos',
			assetName: asset.name,
		})
		expect(content.kind === 'alert' && content.personName).toBeTruthy()
		expect(content.kind === 'alert' && content.distanceMeters).toBeCloseTo(1112, -1)
	})

	it('announces an Alerte closed since the push as closed', async () => {
		const { admin, operation, crew, responder } = await setUp()
		const alert = await crew.caller.alert.raiseSos({ operationId: operation.id })
		const logEntryId = await lastEntryId(operation.id, 'ALERT_RAISED')
		await admin.alert.lift({ id: alert.id })

		const content = await responder.caller.notification.content({ logEntryId })
		expect(content).toMatchObject({ kind: 'alert', event: 'raised', state: 'closed' })
		expect(content.kind === 'alert' && content.distanceMeters).toBeNull()
	})

	it('answers the same NOT_FOUND to a non-recipient, a former member, another Operation and an unknown entry', async () => {
		const { operation, crew, responder, bystander } = await setUp()
		await crew.caller.alert.raiseSos({ operationId: operation.id })
		const logEntryId = await lastEntryId(operation.id, 'ALERT_RAISED')

		// The SOS's own author is not its recipient.
		await expect(crew.caller.notification.content({ logEntryId })).rejects.toThrow(/NOT_FOUND/)
		await expect(bystander.caller.notification.content({ logEntryId })).rejects.toThrow(/NOT_FOUND/)

		const elsewhere = await setUp()
		await expect(elsewhere.responder.caller.notification.content({ logEntryId })).rejects.toThrow(
			/NOT_FOUND/,
		)
		await expect(
			responder.caller.notification.content({ logEntryId: generateId() }),
		).rejects.toThrow(/NOT_FOUND/)

		await db
			.delete(operationMembers)
			.where(
				and(
					eq(operationMembers.operationId, operation.id),
					eq(operationMembers.userId, responder.userId),
				),
			)
		await expect(responder.caller.notification.content({ logEntryId })).rejects.toThrow(/NOT_FOUND/)
	})

	it('refuses a caller without a session', async () => {
		const { operation, crew } = await setUp()
		await crew.caller.alert.raiseSos({ operationId: operation.id })
		const logEntryId = await lastEntryId(operation.id, 'ALERT_RAISED')
		const anonymous: Context = { session: null }
		await expect(createCaller(anonymous).notification.content({ logEntryId })).rejects.toThrow(
			/UNAUTHORIZED/,
		)
	})

	it('gives the author and the text of a Message to its crew', async () => {
		const { admin, operation, asset, crew } = await setUp()
		await admin.message.send({
			operationId: operation.id,
			targetType: 'asset',
			targetAssetId: asset.id,
			text: 'Rendez-vous décalé à 15 h au col.',
			urgent: true,
		})
		const logEntryId = await lastEntryId(operation.id, 'MESSAGE_SENT')
		const content = await crew.caller.notification.content({ logEntryId })
		expect(content).toMatchObject({
			kind: 'message',
			urgent: true,
			text: 'Rendez-vous décalé à 15 h au col.',
			attachments: [],
		})
		expect(content.kind === 'message' && content.authorName).toBeTruthy()
	})

	it('gives the fil to reply into only to who may write there', async () => {
		const { admin, operation, crew } = await setUp()
		await admin.message.send({
			operationId: operation.id,
			targetType: 'operation',
			text: 'Point à 18 h.',
		})
		const logEntryId = await lastEntryId(operation.id, 'MESSAGE_SENT')
		const replyOf = async (caller: typeof crew.caller) => {
			const content = await caller.notification.content({ logEntryId })
			return content.kind === 'message' ? content.reply : undefined
		}
		expect(await replyOf(crew.caller)).toMatchObject({ targetType: 'operation' })
		await admin.operation.update({ id: operation.id, fieldRepliesEnabled: false })
		expect(await replyOf(crew.caller)).toBeNull()
	})

	it('names a new destination, then says it was recalled', async () => {
		const { adminCtx, admin, operation, asset, crew } = await setUp()
		const poi = await admin.poi.create({
			operationId: operation.id,
			name: 'Refuge des Crêtes',
			poiTypeId: await defaultPoiTypeId(adminCtx, operation.id),
			lat: 45.03,
			lon: 2.35,
		})
		await placeAt({ operationId: operation.id, assetId: asset.id, userId: crew.userId }, 45)
		const dispatch = await admin.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
		const logEntryId = await lastEntryId(operation.id, 'POI_ASSIGNMENT_CREATED')

		const fresh = await crew.caller.notification.content({ logEntryId })
		expect(fresh).toMatchObject({ kind: 'destination', name: 'Refuge des Crêtes', removed: false })
		expect(fresh.kind === 'destination' && fresh.distanceMeters).toBeCloseTo(3336, -1)

		await admin.poiAssignment.unassign({ id: dispatch.id })
		const recalled = await crew.caller.notification.content({ logEntryId })
		expect(recalled).toMatchObject({ kind: 'destination', removed: true, distanceMeters: null })
	})

	it('names the point reached', async () => {
		const { adminCtx, admin, operation, asset, crew } = await setUp()
		const poi = await admin.poi.create({
			operationId: operation.id,
			name: 'Fourche #5',
			poiTypeId: await defaultPoiTypeId(adminCtx, operation.id),
			lat: 45,
			lon: 2.35,
		})
		const dispatch = await admin.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
		await crew.caller.poiAssignment.markArrived({ id: dispatch.id })
		const logEntryId = await lastEntryId(operation.id, 'POI_ASSIGNMENT_ARRIVED')
		expect(await crew.caller.notification.content({ logEntryId })).toEqual({
			kind: 'arrival',
			name: 'Fourche #5',
			tour: null,
		})
	})

	it('gives the next point of a Tournée, then says the Tournée is over', async () => {
		const { adminCtx, admin, operation, asset, crew } = await setUp()
		const poiTypeId = await defaultPoiTypeId(adminCtx, operation.id)
		const create = (name: string, lat: number) =>
			admin.poi.create({ operationId: operation.id, name, poiTypeId, lat, lon: 2.35 })
		const fifth = await create('Fourche #5', 45)
		const sixth = await create('Fourche #6', 45.0072)
		const dispatch = await admin.poiAssignment.assign({ poiId: fifth.id, assetId: asset.id })
		await admin.tour.addStop({ assetId: asset.id, poiId: sixth.id })

		await crew.caller.poiAssignment.markArrived({ id: dispatch.id })
		const first = await crew.caller.notification.content({
			logEntryId: await lastEntryId(operation.id, 'POI_ASSIGNMENT_ARRIVED'),
		})
		expect(first).toMatchObject({ kind: 'arrival', name: 'Fourche #5' })
		expect(first.kind === 'arrival' && first.tour?.next?.name).toBe('Fourche #6')
		expect(first.kind === 'arrival' && first.tour?.next?.distanceMeters).toBeCloseTo(801, -1)

		const next = await crew.caller.tour.advance({ assetId: asset.id })
		await crew.caller.poiAssignment.markArrived({ id: next.id })
		const last = await crew.caller.notification.content({
			logEntryId: await lastEntryId(operation.id, 'POI_ASSIGNMENT_ARRIVED'),
		})
		expect(last).toEqual({ kind: 'arrival', name: 'Fourche #6', tour: { next: null } })
	})
})
