// The photo next to each name, in every response and event the apps read, never for the
// public-link visitor, and never an address that is not one of our uploads.
import { db, eq, operationMembers, operationPublicLinks, pool, users } from '@faufil/db'
import { serverConfig } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { setUpMessagingFixture } from './testing/messaging-fixture'
import {
	createCaller,
	nextEventOfType,
	signUpAndAuthenticate,
	waitFor,
} from './testing/router-harness'

afterAll(async () => {
	await pool.end()
})

const photo = () => `${serverConfig().apiBaseUrl}/api/uploads/files/${crypto.randomUUID()}.webp`

async function setPhoto(userId: string, image: string | null): Promise<void> {
	await db.update(users).set({ image }).where(eq(users.id, userId))
}

// The messaging fixture, each of its three people with a photo of their own, except the Éditeur
// whose stored value predates the rule and points elsewhere.
async function withPhotos() {
	const fixture = await setUpMessagingFixture()
	const adminPhoto = photo()
	const memberPhoto = photo()
	await setPhoto(fixture.adminUserId, adminPhoto)
	await setPhoto(fixture.memberUserId, memberPhoto)
	await setPhoto(fixture.editorUserId, 'https://exemple.org/a.png')
	return { ...fixture, adminPhoto, memberPhoto }
}

async function addPublicLinkVisitor(fixture: Awaited<ReturnType<typeof withPhotos>>) {
	const { userId, ctx } = await signUpAndAuthenticate()
	await setPhoto(userId, photo())
	await db.insert(operationPublicLinks).values({
		id: crypto.randomUUID(),
		operationId: fixture.operation.id,
		label: 'Prospect',
		secretHash: crypto.randomUUID(),
		serviceUserId: userId,
		operationType: 'REAL',
	})
	await db.insert(operationMembers).values({
		id: crypto.randomUUID(),
		operationId: fixture.operation.id,
		userId,
		organizationId: fixture.org.id,
		role: 'OBSERVER',
	})
	return ctx
}

describe('profile photos in responses', () => {
	it('crews carry the photo of each crew member', async () => {
		const fixture = await withPhotos()
		const operationId = fixture.operation.id

		const active = await createCaller(fixture.adminCtx).assignment.listActive({ operationId })
		expect(active.find((row) => row.userId === fixture.memberUserId)?.userImage).toBe(
			fixture.memberPhoto,
		)

		const roster = await createCaller(fixture.memberCtx).assignment.listMyOrganizationRoster({
			operationId,
		})
		expect(roster.find((row) => row.userId === fixture.memberUserId)?.userImage).toBe(
			fixture.memberPhoto,
		)
	})

	it('Messages carry the author photo in send, list, threads and message.created', async () => {
		const fixture = await withPhotos()
		const operationId = fixture.operation.id
		const pc = await createCaller(fixture.adminCtx).realtime.subscribe({ operationId })
		const pcEvents = pc[Symbol.asyncIterator]()
		const field = await createCaller(fixture.memberCtx).realtime.subscribeField({ operationId })
		const fieldEvents = field[Symbol.asyncIterator]()
		const pcEvent = nextEventOfType(pcEvents, 'message.created')
		const fieldEvent = nextEventOfType(fieldEvents, 'message.created')

		const sent = await createCaller(fixture.adminCtx).message.send({
			operationId,
			targetType: 'operation',
			text: 'Point de rassemblement au pont.',
		})
		expect(sent.authorImage).toBe(fixture.adminPhoto)
		expect((await pcEvent).authorImage).toBe(fixture.adminPhoto)
		expect((await fieldEvent).authorImage).toBe(fixture.adminPhoto)
		await pcEvents.return?.()
		await fieldEvents.return?.()

		const listed = await createCaller(fixture.memberCtx).message.list({
			operationId,
			kind: 'target',
			targetType: 'operation',
		})
		expect(listed.at(-1)?.authorImage).toBe(fixture.adminPhoto)
		const mine = await createCaller(fixture.memberCtx).message.list({ operationId, kind: 'mine' })
		expect(mine.at(-1)?.authorImage).toBe(fixture.adminPhoto)

		const threads = await createCaller(fixture.memberCtx).message.threads({ operationId })
		const all = threads.find((thread) => thread.targetType === 'operation')
		expect(all?.lastMessage?.authorImage).toBe(fixture.adminPhoto)
	})

	it('Journal entries carry the author photo in create, list and logEntry.created', async () => {
		const fixture = await withPhotos()
		const operationId = fixture.operation.id
		const subscription = await createCaller(fixture.adminCtx).logEntry.subscribe({ operationId })
		const events = subscription[Symbol.asyncIterator]()
		const live = (async () => {
			for (let i = 0; i < 10; i++) {
				const { value } = await events.next()
				if (value?.kind === 'manual') return value
			}
			throw new Error('no manual entry received')
		})()

		const created = await createCaller(fixture.adminCtx).logEntry.create({
			operationId,
			content: 'Relève de l’équipe Alpha.',
			visibility: 'OPERATION',
		})
		expect(created.authorImage).toBe(fixture.adminPhoto)
		expect((await live).authorImage).toBe(fixture.adminPhoto)
		await events.return?.()

		const listed = await createCaller(fixture.memberCtx).logEntry.list({ operationId })
		expect(listed.find((row) => row.id === created.id)?.authorImage).toBe(fixture.adminPhoto)
	})

	it('Organization members and Operation participants carry their photo', async () => {
		const fixture = await withPhotos()

		const members = await createCaller(fixture.adminCtx).organizationMember.list({
			organizationId: fixture.org.id,
		})
		expect(members.find((row) => row.userId === fixture.adminUserId)?.userImage).toBe(
			fixture.adminPhoto,
		)

		const participants = await createCaller(fixture.adminCtx).operationMember.list({
			operationId: fixture.operation.id,
		})
		expect(participants.find((row) => row.userId === fixture.memberUserId)?.userImage).toBe(
			fixture.memberPhoto,
		)
	})

	it('a stored address that is not one of our uploads is served as null', async () => {
		const fixture = await withPhotos()
		const operationId = fixture.operation.id

		const participants = await createCaller(fixture.adminCtx).operationMember.list({ operationId })
		expect(participants.find((row) => row.userId === fixture.editorUserId)?.userImage).toBeNull()

		const sent = await createCaller(fixture.editorCtx).message.send({
			operationId,
			targetType: 'organization',
			targetOrganizationId: fixture.org.id,
			text: 'Bien reçu.',
		})
		expect(sent.authorImage).toBeNull()
	})

	it('a person without a photo gets null', async () => {
		const fixture = await withPhotos()
		await setPhoto(fixture.memberUserId, null)

		const active = await createCaller(fixture.adminCtx).assignment.listActive({
			operationId: fixture.operation.id,
		})
		expect(active.find((row) => row.userId === fixture.memberUserId)?.userImage).toBeNull()
	})
})

describe('the public-link visitor gets no photo', () => {
	it('in any response', async () => {
		const fixture = await withPhotos()
		const visitor = createCaller(await addPublicLinkVisitor(fixture))
		const operationId = fixture.operation.id
		await createCaller(fixture.adminCtx).message.send({
			operationId,
			targetType: 'operation',
			text: 'Point de rassemblement au pont.',
		})
		await createCaller(fixture.adminCtx).logEntry.create({
			operationId,
			content: 'Relève de l’équipe Alpha.',
			visibility: 'OPERATION',
		})

		const listed = await visitor.message.list({
			operationId,
			kind: 'target',
			targetType: 'operation',
		})
		expect(listed.length).toBeGreaterThan(0)
		expect(listed.every((row) => row.authorImage === null)).toBe(true)

		const threads = await visitor.message.threads({ operationId })
		expect(threads.every((thread) => (thread.lastMessage?.authorImage ?? null) === null)).toBe(true)

		const journal = await waitFor(async () => {
			const rows = await visitor.logEntry.list({ operationId })
			return rows.some((row) => row.kind === 'manual') ? rows : undefined
		})
		expect(journal.every((row) => row.authorImage === null)).toBe(true)

		const participants = await visitor.operationMember.list({ operationId })
		expect(participants.every((row) => row.userImage === null)).toBe(true)

		const crews = await visitor.assignment.listActive({ operationId })
		expect(crews.length).toBeGreaterThan(0)
		expect(crews.every((row) => row.userImage === null)).toBe(true)
	})

	it('in any live event', async () => {
		const fixture = await withPhotos()
		const visitor = createCaller(await addPublicLinkVisitor(fixture))
		const operationId = fixture.operation.id
		const raw = (await visitor.realtime.subscribe({ operationId }))[Symbol.asyncIterator]()
		const journal = (await visitor.logEntry.subscribe({ operationId }))[Symbol.asyncIterator]()
		const message = nextEventOfType(raw, 'message.created')
		const entry = (async () => {
			for (let i = 0; i < 10; i++) {
				const { value } = await journal.next()
				if (value?.kind === 'manual') return value
			}
			throw new Error('no manual entry received')
		})()

		await createCaller(fixture.adminCtx).message.send({
			operationId,
			targetType: 'operation',
			text: 'Point de rassemblement au pont.',
		})
		await createCaller(fixture.adminCtx).logEntry.create({
			operationId,
			content: 'Relève de l’équipe Alpha.',
			visibility: 'OPERATION',
		})

		expect((await message).authorImage).toBeNull()
		expect((await entry).authorImage).toBeNull()
		await raw.return?.()
		await journal.return?.()
	})
})
