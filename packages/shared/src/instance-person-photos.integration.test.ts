// The photo of each person in the Instance administration reads, through profileImage(),
// and the Organisations of each person in the User directory.
import {
	agents,
	assignments,
	db,
	eq,
	instanceManagers,
	logEntries,
	organizations,
	pool,
	users,
} from '@faufil/db'
import { serverConfig } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { listInstanceUsers } from './instance-users'
import { countPoolQueries } from './testing/count-pool-queries'
import {
	addOrganizationMember,
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from './testing/router-harness'

afterAll(async () => {
	await pool.end()
})

const ownPhoto = () => `${serverConfig().apiBaseUrl}/api/uploads/files/${crypto.randomUUID()}.webp`
const EXTERNAL = 'https://exemple.org/photo.png'

async function person(name: string, image: string | null) {
	const { userId, ctx } = await signUpAndAuthenticate()
	await db.update(users).set({ name, image }).where(eq(users.id, userId))
	return { userId, ctx }
}

async function manager(image: string | null = null) {
	const created = await person(`Gestionnaire ${crypto.randomUUID()}`, image)
	await db.insert(instanceManagers).values({ userId: created.userId })
	return created
}

describe('instance administration reads carry the photo', () => {
	it('users list and fiche: our upload kept, an external address made null', async () => {
		const prefix = `Photos-${crypto.randomUUID()}`
		const photo = ownPhoto()
		const withPhoto = await person(`${prefix} Lina`, photo)
		const external = await person(`${prefix} Marc`, EXTERNAL)
		const caller = createCaller((await manager()).ctx)

		const { rows } = await caller.instanceAdmin.listUsers({ q: prefix })
		expect(rows.find((row) => row.id === withPhoto.userId)?.userImage).toBe(photo)
		expect(rows.find((row) => row.id === external.userId)?.userImage).toBeNull()

		expect((await caller.instanceAdmin.getUser({ userId: withPhoto.userId }))?.userImage).toBe(
			photo,
		)
		expect((await caller.instanceAdmin.getUser({ userId: external.userId }))?.userImage).toBeNull()
	})

	it('members of an Organisation and of an Operation, a deleted account included', async () => {
		const photo = ownPhoto()
		const owner = await person('Lina Martin', photo)
		const org = await createOrganizationAs(owner.ctx)
		const external = await person('Marc Petit', EXTERNAL)
		await addOrganizationMember(org.betterAuthOrganizationId, external.userId, 'MEMBER')
		const { operation } = await createOperationWithAssetAs(owner.ctx, org.id)
		const caller = createCaller((await manager()).ctx)

		const orgDetail = await caller.instanceAdmin.getOrganization({ organizationId: org.id })
		const orgImages = new Map(
			(orgDetail?.members ?? []).map((member) => [member.userId, member.userImage]),
		)
		expect(orgImages.get(owner.userId)).toBe(photo)
		expect(orgImages.get(external.userId)).toBeNull()

		const opDetail = await caller.instanceAdmin.getOperation({ operationId: operation.id })
		expect(opDetail?.members.find((member) => member.userId === owner.userId)?.userImage).toBe(
			photo,
		)

		await db.delete(users).where(eq(users.id, external.userId))
		const afterDeletion = await caller.instanceAdmin.getOrganization({ organizationId: org.id })
		expect(afterDeletion?.members.map((member) => member.userId)).not.toContain(external.userId)
	})

	it('Journal of an Operation: the author photo, none once the author is gone', async () => {
		const photo = ownPhoto()
		const author = await person('Lina Martin', photo)
		const org = await createOrganizationAs(author.ctx)
		const { operation } = await createOperationWithAssetAs(author.ctx, org.id)
		const caller = createCaller((await manager()).ctx)

		const journal = await caller.instanceAdmin.getOperationJournal({ operationId: operation.id })
		const byAuthor = journal.rows.filter((row) => row.authorId === author.userId)
		expect(byAuthor.length).toBeGreaterThan(0)
		expect(byAuthor.every((row) => row.authorImage === photo)).toBe(true)
		const actions = await caller.instanceAdmin.listRecentActions({ limit: 100 })
		const action = actions.rows.find((row) => row.operationId === operation.id)
		expect(action?.authorImage).toBe(photo)

		// An anonymized entry keeps no author: no name, no photo.
		await db
			.update(logEntries)
			.set({ authorId: null })
			.where(eq(logEntries.operationId, operation.id))
		const anonymized = await caller.instanceAdmin.getOperationJournal({ operationId: operation.id })
		expect(anonymized.rows.filter((row) => row.kind === 'system').length).toBeGreaterThan(0)
		for (const row of anonymized.rows.filter((entry) => entry.kind === 'system')) {
			expect(row.authorImage).toBeNull()
		}
	})

	it('Terrain: the photo of the person tracked', async () => {
		const photo = ownPhoto()
		const tracked = await person('Lina Martin', photo)
		const org = await createOrganizationAs(tracked.ctx)
		const { operation, asset } = await createOperationWithAssetAs(tracked.ctx, org.id)
		const trackedCaller = createCaller(tracked.ctx)
		await trackedCaller.operation.update({ id: operation.id, status: 'ACTIVE' })
		const assignment = await trackedCaller.assignment.assign({
			operationId: operation.id,
			userId: tracked.userId,
			assetId: asset.id,
		})
		const caller = createCaller((await manager()).ctx)

		const rows = await caller.instanceAdmin.listTrackerFreshness({ operationId: operation.id })
		expect(rows.find((row) => row.userId === tracked.userId)?.trackerImage).toBe(photo)
		await db
			.update(assignments)
			.set({ endedAt: new Date() })
			.where(eq(assignments.id, assignment.id))
	})

	it('Registre: the photo of the actor, none for a deleted account', async () => {
		const photo = ownPhoto()
		const actor = await manager(photo)
		const gone = await manager(photo)
		const someone = await person('Marc Petit', null)
		await createCaller(actor.ctx).instanceAdmin.getUser({ userId: someone.userId })
		await createCaller(gone.ctx).instanceAdmin.getUser({ userId: someone.userId })
		await db.delete(users).where(eq(users.id, gone.userId))
		const caller = createCaller(actor.ctx)

		const mine = await caller.instanceAdmin.listAuditLog({ actorUserId: actor.userId })
		expect(mine.rows.length).toBeGreaterThan(0)
		expect(mine.rows.every((row) => row.actorImage === photo)).toBe(true)
		const deleted = await caller.instanceAdmin.listAuditLog({ actorUserId: gone.userId })
		expect(deleted.rows.length).toBeGreaterThan(0)
		expect(deleted.rows.every((row) => row.actorImage === null)).toBe(true)
	})

	it('an Agent is flagged as one: Organisation and Operation members, Journal, Registre', async () => {
		const owner = await person('Lina Martin', null)
		const org = await createOrganizationAs(owner.ctx)
		const { operation } = await createOperationWithAssetAs(owner.ctx, org.id)
		await db.insert(agents).values({ userId: owner.userId })
		const im = await manager()
		const caller = createCaller(im.ctx)

		const orgDetail = await caller.instanceAdmin.getOrganization({ organizationId: org.id })
		expect(orgDetail?.members.find((m) => m.userId === owner.userId)?.isAgent).toBe(true)
		const opDetail = await caller.instanceAdmin.getOperation({ operationId: operation.id })
		expect(opDetail?.members.find((m) => m.userId === owner.userId)?.isAgent).toBe(true)
		const journal = await caller.instanceAdmin.getOperationJournal({ operationId: operation.id })
		expect(journal.rows.find((row) => row.authorId === owner.userId)?.authorIsAgent).toBe(true)

		const registry = await caller.instanceAdmin.listAuditLog({ actorUserId: im.userId })
		expect(registry.rows.every((row) => row.actorIsAgent === false)).toBe(true)
		await db.insert(agents).values({ userId: im.userId })
		const asAgent = await caller.instanceAdmin.listAuditLog({ actorUserId: im.userId })
		expect(asAgent.rows.length).toBeGreaterThan(0)
		expect(asAgent.rows.every((row) => row.actorIsAgent)).toBe(true)
	})

	it('stay reserved to the Instance Manager', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const caller = createCaller(ctx).instanceAdmin
		const id = crypto.randomUUID()
		const reads = [
			() => caller.listUsers({}),
			() => caller.getUser({ userId: id }),
			() => caller.getOrganization({ organizationId: id }),
			() => caller.getOperation({ operationId: id }),
			() => caller.getOperationJournal({ operationId: id }),
			() => caller.listRecentActions({}),
			() => caller.listTrackerFreshness(),
			() => caller.listAuditLog({}),
		]
		for (const read of reads) {
			await expect(read()).rejects.toMatchObject({ code: 'FORBIDDEN' })
		}
	})
})

describe('listInstanceUsers: the Organisations of each person', () => {
	async function memberOf(count: number, prefix: string, label: string) {
		const member = await person(`${prefix} ${label}`, null)
		const ids: string[] = []
		for (let index = 0; index < count; index++) {
			const org = await createOrganizationAs(member.ctx)
			await db
				.update(organizations)
				.set({
					name: `${label} ${index}`,
					logoUrl: index === 0 ? 'https://exemple.org/logo.png' : null,
				})
				.where(eq(organizations.id, org.id))
			ids.push(org.id)
		}
		return { ...member, organizationIds: ids }
	}

	it('names and logos of one or two, the count alone from three', async () => {
		const prefix = `Orgs-${crypto.randomUUID()}`
		const none = await memberOf(0, prefix, 'Aucune')
		const one = await memberOf(1, prefix, 'Une')
		const two = await memberOf(2, prefix, 'Deux')
		const three = await memberOf(3, prefix, 'Trois')

		const { rows } = await listInstanceUsers({ q: prefix, view: 'all', limit: 10 })
		const row = (id: string) => rows.find((entry) => entry.id === id)
		expect(row(none.userId)).toMatchObject({ organizationCount: 0, organizations: [] })
		expect(row(one.userId)).toMatchObject({
			organizationCount: 1,
			organizations: [
				{ id: one.organizationIds[0], name: 'Une 0', logoUrl: 'https://exemple.org/logo.png' },
			],
		})
		expect(row(two.userId)?.organizationCount).toBe(2)
		expect(row(two.userId)?.organizations.map((org) => [org.name, org.logoUrl])).toEqual([
			['Deux 0', 'https://exemple.org/logo.png'],
			['Deux 1', null],
		])
		expect(row(three.userId)).toMatchObject({ organizationCount: 3, organizations: [] })
	})

	it('reads the page in the same number of queries, whatever the number of rows', async () => {
		const prefix = `Queries-${crypto.randomUUID()}`
		await memberOf(2, prefix, 'Premier')
		const measure = () =>
			countPoolQueries(() => listInstanceUsers({ q: prefix, view: 'all', limit: 50 }))
		const before = await measure()
		await memberOf(1, prefix, 'Deuxième')
		await memberOf(2, prefix, 'Troisième')
		await memberOf(3, prefix, 'Quatrième')
		expect(await measure()).toBe(before)
	})
})
