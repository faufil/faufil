import {
	db,
	messageAttachments,
	operationMembers,
	operationOrganizations,
	operationPublicLinks,
	pool,
} from '@faufil/db'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { setUpMessagingFixture } from '../testing/messaging-fixture'
import {
	createCaller,
	createOrganizationAs,
	defaultAssetTypeId,
	signUpAndAuthenticate,
} from '../testing/router-harness'
import { MESSAGE_FILES_PAGE_LIMIT } from './message-files'

afterAll(async () => {
	await pool.end()
})

type Fixture = Awaited<ReturnType<typeof setUpMessagingFixture>>
type Fil =
	| { targetType: 'operation' }
	| { targetType: 'organization'; targetOrganizationId: string }
	| { targetType: 'team'; targetTeamId: string }
	| { targetType: 'asset'; targetAssetId: string }

interface SendOptions {
	ctx?: Fixture['adminCtx']
	uploaderId?: string
	mimeType?: string
	size?: number
	count?: number
}

// Uploads `count` files for the fil and sends them in one Message. Returns the files' ids.
async function sendFiles(fixture: Fixture, fil: Fil, options: SendOptions = {}) {
	const ids: string[] = []
	for (let index = 0; index < (options.count ?? 1); index++) {
		const id = crypto.randomUUID()
		await db.insert(messageAttachments).values({
			id,
			operationId: fixture.operation.id,
			uploaderId: options.uploaderId ?? fixture.adminUserId,
			...fil,
			mimeType: options.mimeType ?? 'image/webp',
			size: options.size ?? 1000,
			name: options.mimeType === 'application/pdf' ? 'plan.pdf' : 'pont.jpg',
		})
		ids.push(id)
	}
	await createCaller(options.ctx ?? fixture.adminCtx).message.send({
		operationId: fixture.operation.id,
		...fil,
		text: '',
		attachmentIds: ids,
	})
	return ids
}

// A second Organization in the Operation, with its own Équipe and Moyen.
async function otherOrganization(fixture: Fixture) {
	const org = await createOrganizationAs(fixture.adminCtx)
	await db.insert(operationOrganizations).values({
		id: crypto.randomUUID(),
		operationId: fixture.operation.id,
		organizationId: org.id,
	})
	const admin = createCaller(fixture.adminCtx)
	const team = await admin.team.create({
		name: 'Bravo',
		operationId: fixture.operation.id,
		organizationId: org.id,
	})
	const statuses = await admin.assetStatus.list({ operationId: fixture.operation.id })
	const asset = await admin.asset.create({
		name: 'VSAV 2',
		assetTypeId: await defaultAssetTypeId(fixture.adminCtx, fixture.operation.id),
		organizationId: org.id,
		operationId: fixture.operation.id,
		teamId: team.id,
		statusId: statuses.find((s) => s.code === 'active')?.id as string,
	})
	return { org, team, asset }
}

function filesOf(ctx: Fixture['adminCtx'], operationId: string, extra: object = {}) {
	return createCaller(ctx).message.files({ operationId, ...extra })
}

describe('message.files', () => {
	describe('the audience of the Messages', () => {
		let fixture: Fixture
		let own: Record<'operation' | 'team' | 'asset' | 'organization', string[]>
		let foreign: Record<'Moyen' | 'Équipe' | 'Organisation', string[]>

		beforeAll(async () => {
			fixture = await setUpMessagingFixture()
			const other = await otherOrganization(fixture)
			own = {
				operation: await sendFiles(fixture, { targetType: 'operation' }),
				team: await sendFiles(fixture, { targetType: 'team', targetTeamId: fixture.team.id }),
				asset: await sendFiles(fixture, { targetType: 'asset', targetAssetId: fixture.asset.id }),
				organization: await sendFiles(fixture, {
					targetType: 'organization',
					targetOrganizationId: fixture.org.id,
				}),
			}
			foreign = {
				Moyen: await sendFiles(fixture, { targetType: 'asset', targetAssetId: other.asset.id }),
				Équipe: await sendFiles(fixture, { targetType: 'team', targetTeamId: other.team.id }),
				Organisation: await sendFiles(fixture, {
					targetType: 'organization',
					targetOrganizationId: other.org.id,
				}),
			}
		})

		it.each(['Moyen', 'Équipe', 'Organisation'] as const)(
			"an Éditeur gets neither the files nor the counts of another Organization's %s fil",
			async (label) => {
				const result = await filesOf(fixture.editorCtx, fixture.operation.id)
				expect(result.files.map((file) => file.id)).not.toContain(foreign[label][0])
				expect(result.totals.all).toEqual({ count: 4, size: 4000 })
				expect(result.totals.image.count).toBe(4)
			},
		)

		it('the Éditeur gets every fil of their own Organization', async () => {
			const result = await filesOf(fixture.editorCtx, fixture.operation.id)
			expect(result.files.map((file) => file.id).sort()).toEqual(Object.values(own).flat().sort())
		})

		it('an Observateur reads like the Éditeur: their own Organization only', async () => {
			const { userId, ctx } = await signUpAndAuthenticate()
			await db.insert(operationMembers).values({
				id: crypto.randomUUID(),
				operationId: fixture.operation.id,
				userId,
				organizationId: fixture.org.id,
				role: 'OBSERVER',
			})
			const result = await filesOf(ctx, fixture.operation.id)
			expect(result.files.map((file) => file.id).sort()).toEqual(Object.values(own).flat().sort())
			expect(result.totals.all.count).toBe(4)
		})

		it('an Admin gets every file of the Operation', async () => {
			const result = await filesOf(fixture.adminCtx, fixture.operation.id)
			expect(result.totals.all.count).toBe(7)
		})

		it('a Membre gets « Tous », their Organisation, Équipe and Moyen, nothing of the other', async () => {
			const result = await filesOf(fixture.memberCtx, fixture.operation.id)
			expect(result.files.map((file) => file.id).sort()).toEqual(Object.values(own).flat().sort())
			expect(result.totals.all.count).toBe(4)
		})

		it('names the fil of each file, none for « Tous »', async () => {
			const result = await filesOf(fixture.adminCtx, fixture.operation.id)
			const label = (id: string | undefined) =>
				result.files.find((file) => file.id === id)?.threadLabel
			expect(label(own.operation[0])).toBeNull()
			expect(label(own.team[0])).toBe('Alpha')
			expect(label(foreign.Moyen[0])).toBe('VSAV 2')
		})
	})

	it('refuses the public-link visitor, even as an Observateur of the Operation', async () => {
		const fixture = await setUpMessagingFixture()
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
		await expect(filesOf(visitorCtx, fixture.operation.id)).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
	})

	it('refuses a malformed cursor as a bad request', async () => {
		const fixture = await setUpMessagingFixture()
		await expect(
			filesOf(fixture.adminCtx, fixture.operation.id, {
				cursor: { sentAt: 'hier', id: crypto.randomUUID() },
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
	})

	it('refuses a non-member', async () => {
		const fixture = await setUpMessagingFixture()
		const { ctx } = await signUpAndAuthenticate()
		await expect(filesOf(ctx, fixture.operation.id)).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('leaves out a removed file and an upload never sent', async () => {
		const fixture = await setUpMessagingFixture()
		const [removed] = await sendFiles(fixture, { targetType: 'operation' })
		await createCaller(fixture.adminCtx).message.removeAttachment({
			attachmentId: removed as string,
		})
		await db.insert(messageAttachments).values({
			id: crypto.randomUUID(),
			operationId: fixture.operation.id,
			uploaderId: fixture.adminUserId,
			targetType: 'operation',
			mimeType: 'image/webp',
			size: 10,
			name: 'brouillon.jpg',
		})
		const result = await filesOf(fixture.adminCtx, fixture.operation.id)
		expect(result.files).toEqual([])
		expect(result.totals.all).toEqual({ count: 0, size: 0 })
	})

	it('filters photos or documents, and the chips still count both', async () => {
		const fixture = await setUpMessagingFixture()
		await sendFiles(fixture, { targetType: 'operation' }, { count: 2, size: 300 })
		const [pdf] = await sendFiles(
			fixture,
			{ targetType: 'operation' },
			{ mimeType: 'application/pdf', size: 5000 },
		)
		const result = await filesOf(fixture.adminCtx, fixture.operation.id, { kind: 'document' })
		expect(result.files.map((file) => file.id)).toEqual([pdf])
		expect(result.totals).toEqual({
			all: { count: 3, size: 5600 },
			image: { count: 2, size: 600 },
			document: { count: 1, size: 5000 },
		})
	})

	it("filters by the author's Moyen, and the legend names it", async () => {
		const fixture = await setUpMessagingFixture()
		await sendFiles(fixture, { targetType: 'operation' })
		const [fromField] = await sendFiles(
			fixture,
			{ targetType: 'asset', targetAssetId: fixture.asset.id },
			{ ctx: fixture.memberCtx, uploaderId: fixture.memberUserId },
		)
		const result = await filesOf(fixture.adminCtx, fixture.operation.id, {
			assetId: fixture.asset.id,
		})
		expect(result.files).toMatchObject([
			{ id: fromField, authorAssetName: 'Ambulance', fromCoordination: false },
		])
		expect(result.totals.all.count).toBe(1)

		const all = await filesOf(fixture.adminCtx, fixture.operation.id)
		expect(all.files.find((file) => file.id !== fromField)?.fromCoordination).toBe(true)
	})

	it('filters by day, with the bounds as the browser sends them (ISO strings)', async () => {
		const fixture = await setUpMessagingFixture()
		await sendFiles(fixture, { targetType: 'operation' })
		const now = Date.now()
		const around = {
			from: new Date(now - 60_000).toISOString(),
			to: new Date(now + 60_000).toISOString(),
		}
		const before = {
			from: new Date(now - 7_200_000).toISOString(),
			to: new Date(now - 3_600_000).toISOString(),
		}
		expect((await filesOf(fixture.adminCtx, fixture.operation.id, around)).files).toHaveLength(1)
		const empty = await filesOf(fixture.adminCtx, fixture.operation.id, before)
		expect(empty.files).toEqual([])
		expect(empty.totals.all.count).toBe(0)
	})

	it('pages from the most recent, without a file twice or missed', async () => {
		const fixture = await setUpMessagingFixture()
		const sent: string[] = []
		while (sent.length < MESSAGE_FILES_PAGE_LIMIT + 5) {
			sent.push(...(await sendFiles(fixture, { targetType: 'operation' }, { count: 10 })))
		}
		const first = await filesOf(fixture.adminCtx, fixture.operation.id)
		expect(first.files).toHaveLength(MESSAGE_FILES_PAGE_LIMIT)
		expect(first.nextCursor).not.toBeNull()
		expect(sent.slice(-10).sort()).toEqual(
			first.files
				.slice(0, 10)
				.map((file) => file.id)
				.sort(),
		)

		const second = await filesOf(fixture.adminCtx, fixture.operation.id, {
			cursor: first.nextCursor,
		})
		expect(second.nextCursor).toBeNull()
		const seen = [...first.files, ...second.files].map((file) => file.id)
		expect(new Set(seen).size).toBe(sent.length)
		expect(seen.sort()).toEqual(sent.sort())
	})
})
