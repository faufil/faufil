import { db, messageAttachments, operationMembers, operationPublicLinks, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { countPoolQueries } from '../testing/count-pool-queries'
import { setUpMessagingFixture } from '../testing/messaging-fixture'
import { createCaller, defaultAssetTypeId, signUpAndAuthenticate } from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

type Fixture = Awaited<ReturnType<typeof setUpMessagingFixture>>

// `message.threads` and `message.recipients` make the same number of queries
// whatever the number of Moyens of the Operation.

// `extra` more Moyens in the fixture's Team, each with a message in its own fil.
async function addAssetsWithMessages(fixture: Fixture, extra: number): Promise<void> {
	const admin = createCaller(fixture.adminCtx)
	const assetTypeId = await defaultAssetTypeId(fixture.adminCtx, fixture.operation.id)
	for (let index = 0; index < extra; index++) {
		const asset = await admin.asset.create({
			name: `Moyen ${index}`,
			assetTypeId,
			organizationId: fixture.org.id,
			operationId: fixture.operation.id,
			teamId: fixture.team.id,
			statusId: fixture.asset.statusId,
		})
		await admin.message.send({
			operationId: fixture.operation.id,
			targetType: 'asset',
			targetAssetId: asset.id,
			text: `Message ${index}`,
		})
	}
}

async function queriesFor(assetCount: number) {
	const fixture = await setUpMessagingFixture()
	await addAssetsWithMessages(fixture, assetCount - 1)
	const admin = createCaller(fixture.adminCtx)
	const teamMessage = await admin.message.send({
		operationId: fixture.operation.id,
		targetType: 'team',
		targetTeamId: fixture.team.id,
		text: 'Équipe',
	})

	const threads = await countPoolQueries(() =>
		admin.message.threads({ operationId: fixture.operation.id }),
	)
	const recipients = await countPoolQueries(() =>
		admin.message.recipients({ messageId: teamMessage.id }),
	)
	const listed = await admin.message.recipients({ messageId: teamMessage.id })
	expect(listed).toHaveLength(assetCount)
	return { threads, recipients }
}

describe('message.threads and message.recipients query count', () => {
	it('is the same for 2 and for 50 Moyens', async () => {
		const small = await queriesFor(2)
		const large = await queriesFor(50)
		expect(large).toEqual(small)
	}, 120_000)

	it('keeps the last message of each fil, its files, and empty fils', async () => {
		const fixture = await setUpMessagingFixture()
		const admin = createCaller(fixture.adminCtx)
		await admin.message.send({
			operationId: fixture.operation.id,
			targetType: 'operation',
			text: 'Premier',
		})
		const fileId = crypto.randomUUID()
		await db.insert(messageAttachments).values({
			id: fileId,
			operationId: fixture.operation.id,
			uploaderId: fixture.adminUserId,
			targetType: 'operation',
			mimeType: 'image/webp',
			size: 1234,
			name: 'photo.jpg',
			width: 640,
			height: 480,
		})
		const last = await admin.message.send({
			operationId: fixture.operation.id,
			targetType: 'operation',
			text: 'Dernier',
			attachmentIds: [fileId],
		})

		const threads = await admin.message.threads({ operationId: fixture.operation.id })
		const allThread = threads.find((thread) => thread.targetType === 'operation')
		expect(allThread?.lastMessage?.id).toBe(last.id)
		expect(allThread?.lastMessage?.attachments).toMatchObject([{ id: fileId, name: 'photo.jpg' }])
		const assetThread = threads.find((thread) => thread.targetAssetId === fixture.asset.id)
		expect(assetThread?.lastMessage).toBeNull()

		// The public-link visitor sees the file, never its name.
		const { userId: visitorId, ctx: visitorCtx } = await signUpAndAuthenticate()
		await db.insert(operationPublicLinks).values({
			id: crypto.randomUUID(),
			operationId: fixture.operation.id,
			label: 'Prospect',
			secretHash: crypto.randomUUID(),
			serviceUserId: visitorId,
			operationType: 'REAL',
		})
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: fixture.operation.id,
			userId: visitorId,
			organizationId: fixture.org.id,
			role: 'OBSERVER',
		})
		const visible = await createCaller(visitorCtx).message.threads({
			operationId: fixture.operation.id,
		})
		const visitorAllThread = visible.find((thread) => thread.targetType === 'operation')
		expect(visitorAllThread?.lastMessage?.attachments).toMatchObject([{ id: fileId, name: null }])
	})
})
