import { assets, db, eq, messages, operationMembers, operationOrganizations, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { resolveRecipients } from '../push/resolve-recipients'
import { setUpMessagingFixture } from '../testing/messaging-fixture'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultPoiTypeId,
	nextEventOfType,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

type Fixture = Awaited<ReturnType<typeof setUpMessagingFixture>>

// A second Moyen of the Operation, crewed, in another Organization when one is given.
async function addAsset(fixture: Fixture, name: string, organizationId = fixture.org.id) {
	const [model] = await db.select().from(assets).where(eq(assets.id, fixture.asset.id))
	if (!model) throw new Error('asset missing')
	const id: string = crypto.randomUUID()
	await db.insert(assets).values({
		id,
		operationId: fixture.operation.id,
		organizationId,
		name,
		assetTypeId: model.assetTypeId,
		statusId: model.statusId,
	})
	return id
}

async function createPoi(fixture: Fixture) {
	return createCaller(fixture.adminCtx).poi.create({
		operationId: fixture.operation.id,
		name: 'Citerne de Laval',
		poiTypeId: await defaultPoiTypeId(fixture.adminCtx, fixture.operation.id),
		lat: 44.6824,
		lon: 5.4513,
	})
}

const poiPlace = (id: string) => ({
	kind: 'poi' as const,
	id,
	name: 'Citerne de Laval',
	icon: 'water',
	lat: 44.6824,
	lon: 5.4513,
})

describe('message.send, a place joined', () => {
	it('takes the place’s label as text when none is written, and every read carries it', async () => {
		const fixture = await setUpMessagingFixture()
		const { adminCtx, operation } = fixture
		const poi = await createPoi(fixture)
		const subscription = await createCaller(adminCtx).realtime.subscribe({
			operationId: operation.id,
		})
		const iterator = subscription[Symbol.asyncIterator]()
		const nextEvent = nextEventOfType(iterator, 'message.created')

		const sent = await createCaller(adminCtx).message.send({
			operationId: operation.id,
			targetType: 'operation',
			location: poiPlace(poi.id),
		})

		expect(sent.text).toBe('Citerne de Laval (44.68240, 5.45130)')
		expect(sent.location).toEqual({ ...poiPlace(poi.id), positionAt: null })
		expect(sent.mentions).toEqual([])
		const event = await nextEvent
		await iterator.return?.()
		expect(event.location?.name).toBe('Citerne de Laval')

		const [listed] = await createCaller(adminCtx).message.list({
			operationId: operation.id,
			kind: 'target',
			targetType: 'operation',
		})
		expect(listed?.location?.id).toBe(poi.id)
		const threads = await createCaller(adminCtx).message.threads({ operationId: operation.id })
		const all = threads.find((thread) => thread.targetType === 'operation')
		expect(all?.lastMessage?.location?.id).toBe(poi.id)
	})

	it('adds the place’s name to the Journal when the text does not say it', async () => {
		const fixture = await setUpMessagingFixture()
		const poi = await createPoi(fixture)
		await createCaller(fixture.adminCtx).message.send({
			operationId: fixture.operation.id,
			targetType: 'operation',
			text: 'Rendez-vous là-bas',
			location: poiPlace(poi.id),
		})
		const entry = await waitFor(async () => {
			const rows = await createCaller(fixture.adminCtx).logEntry.list({
				operationId: fixture.operation.id,
			})
			return rows.find((row) => row.code === 'MESSAGE_SENT')
		})
		expect(entry.content).toContain('Rendez-vous là-bas (Citerne de Laval)')
	})

	it('sends with the frozen values a POI deleted meanwhile, refuses one of another Operation', async () => {
		const fixture = await setUpMessagingFixture()
		const gone = await createCaller(fixture.adminCtx).message.send({
			operationId: fixture.operation.id,
			targetType: 'operation',
			location: poiPlace(crypto.randomUUID()),
		})
		expect(gone.location?.name).toBe('Citerne de Laval')

		const other = await setUpMessagingFixture()
		const foreign = await createPoi(other)
		await expect(
			createCaller(fixture.adminCtx).message.send({
				operationId: fixture.operation.id,
				targetType: 'operation',
				location: poiPlace(foreign.id),
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
	})

	it('keeps the name of a Moyen in Pause and drops its coordinates, never puts them in the text', async () => {
		const fixture = await setUpMessagingFixture()
		const { memberCtx, operation, asset } = fixture
		const statuses = await createCaller(memberCtx).assetStatus.list({ operationId: operation.id })
		const unavailable = statuses.find((status) => status.code === 'unavailable')
		if (!unavailable) throw new Error('unavailable status not seeded')
		await createCaller(memberCtx).asset.setMyStatus({
			operationId: operation.id,
			statusId: unavailable.id,
		})

		const sent = await createCaller(fixture.adminCtx).message.send({
			operationId: operation.id,
			targetType: 'operation',
			location: {
				kind: 'asset',
				id: asset.id,
				name: 'Ambulance',
				lat: 44.1,
				lon: 5.2,
				positionAt: '2026-12-28T10:00:00.000Z',
			},
		})

		expect(sent.text).toBe('Ambulance')
		expect(sent.location).toMatchObject({ name: 'Ambulance', lat: null, lon: null })
		expect(sent.location?.positionAt).toBeNull()
	})

	it('drops the coordinates of « Ma position » when its author is in Pause, from the text and Journal too', async () => {
		const fixture = await setUpMessagingFixture()
		const { memberCtx, operation } = fixture
		const statuses = await createCaller(memberCtx).assetStatus.list({ operationId: operation.id })
		const unavailable = statuses.find((status) => status.code === 'unavailable')
		if (!unavailable) throw new Error('unavailable status not seeded')
		// Written offline, then the author paused before the message reached the server.
		await createCaller(memberCtx).asset.setMyStatus({
			operationId: operation.id,
			statusId: unavailable.id,
		})

		const sent = await createCaller(memberCtx).message.send({
			operationId: operation.id,
			targetType: 'operation',
			location: { kind: 'self', lat: 44.1234, lon: 5.4321, positionAt: '2026-12-28T10:00:00Z' },
		})

		expect(sent.location).toEqual({
			kind: 'self',
			id: null,
			name: null,
			icon: null,
			lat: null,
			lon: null,
			positionAt: null,
		})
		expect(sent.text).toBe('Ma position')
		const entry = await waitFor(async () => {
			const rows = await createCaller(fixture.adminCtx).logEntry.list({ operationId: operation.id })
			return rows.find((row) => row.code === 'UPSTREAM_MESSAGE_SENT')
		})
		expect(entry.content).toContain('Ma position')
		expect(JSON.stringify(entry)).not.toMatch(/44\.12|5\.43/)
	})

	it('keeps « Ma position » outside a Pause, and refuses it from the PC', async () => {
		const fixture = await setUpMessagingFixture()
		const self = {
			kind: 'self' as const,
			lat: 44.1,
			lon: 5.2,
			positionAt: '2026-12-28T11:00:00+01:00',
		}
		const sent = await createCaller(fixture.memberCtx).message.send({
			operationId: fixture.operation.id,
			targetType: 'operation',
			location: self,
		})
		expect(sent.text).toBe('Ma position')
		expect(sent.location).toMatchObject({
			lat: 44.1,
			lon: 5.2,
			positionAt: '2026-12-28T10:00:00.000Z',
		})

		await expect(
			createCaller(fixture.adminCtx).message.send({
				operationId: fixture.operation.id,
				targetType: 'operation',
				location: self,
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
	})

	it('keeps the name of a Moyen gone meanwhile without its coordinates, stores the time as UTC', async () => {
		const fixture = await setUpMessagingFixture()
		const place = { kind: 'asset' as const, name: 'Ambulance', lat: 44.1, lon: 5.2 }
		const send = (id: string) =>
			createCaller(fixture.adminCtx).message.send({
				operationId: fixture.operation.id,
				targetType: 'operation',
				location: { ...place, id, positionAt: '2026-12-28T11:00:00+01:00' },
			})

		const gone = await send(crypto.randomUUID())
		expect(gone.location).toMatchObject({ name: 'Ambulance', lat: null, positionAt: null })
		const live = await send(fixture.asset.id)
		expect(live.location).toMatchObject({ lat: 44.1, positionAt: '2026-12-28T10:00:00.000Z' })
	})

	it('lets a field member join only the Moyens of their own Organization', async () => {
		const fixture = await setUpMessagingFixture()
		const { userId: otherAdmin, ctx: otherCtx } = await signUpAndAuthenticate()
		const otherOrg = await createOrganizationAs(otherCtx)
		await db.insert(operationOrganizations).values({
			id: crypto.randomUUID(),
			operationId: fixture.operation.id,
			organizationId: otherOrg.id,
		})
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: fixture.operation.id,
			userId: otherAdmin,
			organizationId: otherOrg.id,
			role: 'EDITOR',
		})
		const otherAsset = await addAsset(fixture, 'Drone voisin', otherOrg.id)
		const place = { kind: 'asset' as const, id: otherAsset, name: 'Drone voisin' }
		const send = (location: typeof place) =>
			createCaller(fixture.memberCtx).message.send({
				operationId: fixture.operation.id,
				targetType: 'operation',
				location,
			})

		await expect(send(place)).rejects.toMatchObject({ code: 'FORBIDDEN' })
		const own = await send({ ...place, id: fixture.asset.id, name: 'Ambulance' })
		expect(own.location?.id).toBe(fixture.asset.id)
	})

	it('keeps an older client’s message working, with no place and no mention', async () => {
		const fixture = await setUpMessagingFixture()
		const sent = await createCaller(fixture.memberCtx).message.send({
			operationId: fixture.operation.id,
			targetType: 'operation',
			text: 'Bien reçu',
		})
		expect(sent.location).toBeNull()
		expect(sent.mentions).toEqual([])
	})
})

describe('message.send, `@` mentions', () => {
	it('stores the mentions, drops a deleted Moyen and refuses one of another Operation', async () => {
		const fixture = await setUpMessagingFixture()
		const text = '@Ambulance et @Disparu'
		const sent = await createCaller(fixture.adminCtx).message.send({
			operationId: fixture.operation.id,
			targetType: 'operation',
			text,
			mentions: [
				{ assetId: fixture.asset.id, start: 0, length: 10 },
				{ assetId: crypto.randomUUID(), start: 14, length: 8 },
			],
		})
		expect(sent.text).toBe(text)
		expect(sent.mentions).toEqual([{ assetId: fixture.asset.id, start: 0, length: 10 }])

		const { ctx } = await signUpAndAuthenticate()
		const foreign = await createOperationWithAssetAs(ctx, (await createOrganizationAs(ctx)).id)
		await expect(
			createCaller(fixture.adminCtx).message.send({
				operationId: fixture.operation.id,
				targetType: 'operation',
				text: '@Ailleurs',
				mentions: [{ assetId: foreign.asset.id, start: 0, length: 9 }],
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
	})

	it('notifies nobody more: the mentioned Moyen’s crew is not a recipient', async () => {
		const fixture = await setUpMessagingFixture()
		const mentionedId = await addAsset(fixture, 'Drone de veille')
		const { userId: pilot } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: fixture.operation.id,
			userId: pilot,
			organizationId: fixture.org.id,
			role: 'MEMBER',
		})
		await createCaller(fixture.adminCtx).assignment.assign({
			operationId: fixture.operation.id,
			userId: pilot,
			assetId: mentionedId,
		})

		const sent = await createCaller(fixture.adminCtx).message.send({
			operationId: fixture.operation.id,
			targetType: 'asset',
			targetAssetId: fixture.asset.id,
			text: 'Suivez @Drone de veille',
			mentions: [{ assetId: mentionedId, start: 7, length: 16 }],
		})

		const recipients = await resolveRecipients({
			id: crypto.randomUUID(),
			operationId: fixture.operation.id,
			authorId: fixture.adminUserId,
			code: 'MESSAGE_SENT',
			level: '2',
			targetType: 'message',
			targetId: sent.id,
		})
		expect(recipients).toEqual([fixture.memberUserId])
		const [row] = await db.select().from(messages).where(eq(messages.id, sent.id))
		expect(row?.mentions).toEqual([{ assetId: mentionedId, start: 7, length: 16 }])
	})
})
