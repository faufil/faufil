import {
	assetPositionHistory,
	assignments,
	db,
	eq,
	messages,
	operationMembers,
	pool,
	positions,
	sessions,
	users,
} from '@faufil/db'
import type { AssetSheetEvent } from '@faufil/domain'
import type { Session, User } from 'better-auth'
import { afterAll, describe, expect, it } from 'vitest'

import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultAssetTypeId,
	defaultPoiTypeId,
	signUpAndAuthenticate,
} from '../testing/router-harness'
import type { Context } from '../trpc-context'

afterAll(async () => {
	await pool.end()
})

// The Journal is written fire-and-forget: let it land before reading.
const settle = () => new Promise((resolve) => setTimeout(resolve, 300))
// Some instants come from Postgres (`defaultNow()`: a Moyen's creation, a Dépêche's start,
// the Journal), others from Node (`endedAt`, `arrivedAt`). The two clocks drift by tens of
// milliseconds here: steps closer than that could swap. A real sheet's steps are seconds apart.
const step = () => new Promise((resolve) => setTimeout(resolve, 150))

async function setUp() {
	const { ctx, userId } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
	const caller = createCaller(ctx)
	return { ctx, userId, org, operation, asset, caller }
}

async function joinOperation(
	operationId: string,
	role: 'MEMBER' | 'OBSERVER' | 'EDITOR',
	organizationId: string,
) {
	const person = await signUpAndAuthenticate()
	await db.insert(operationMembers).values({
		id: crypto.randomUUID(),
		operationId,
		userId: person.userId,
		organizationId,
		role,
	})
	return { ...person, caller: createCaller(person.ctx) }
}

async function messageAt(params: {
	operationId: string
	assetId: string
	authorId: string
	organizationId: string
	at: Date
	text: string
}) {
	await db.insert(messages).values({
		id: crypto.randomUUID(),
		operationId: params.operationId,
		targetType: 'asset',
		targetAssetId: params.assetId,
		authorId: params.authorId,
		authorOrganizationId: params.organizationId,
		text: params.text,
		createdAt: params.at,
	})
}

describe('assetSheet history', () => {
	it('dispatch, seen, arrival then « Disponible » by hand: contiguous segments, events in order', async () => {
		const { caller, userId, operation, asset, ctx } = await setUp()
		const startedAt = new Date()
		await step()
		await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Poste de secours',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})
		await step()
		const dispatch = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
		await step()
		await caller.poiAssignment.acknowledge({ id: dispatch.id })
		await step()
		await caller.poiAssignment.markArrived({ id: dispatch.id })
		const statuses = await caller.assetStatus.list({ operationId: operation.id })
		const available = statuses.find((status) => status.code === 'available')
		await step()
		await caller.asset.update({ id: asset.id, statusId: available?.id as string })
		await settle()

		const input = { operationId: operation.id, assetId: asset.id }
		const segments = await caller.assetSheet.statusSegments({
			...input,
			// ISO strings, as a browser sends them (no data transformer).
			since: new Date(startedAt.getTime() - 60_000).toISOString() as unknown as Date,
			until: new Date(Date.now() + 60_000).toISOString() as unknown as Date,
		})
		expect(segments.length).toBeLessThanOrEqual(4)
		expect(segments.map((segment) => segment.status?.code)).toEqual([
			'active',
			'en_route',
			'active',
			'available',
		])
		for (const [index, segment] of segments.slice(1).entries()) {
			expect(segment.startedAt).toEqual(segments[index]?.endedAt)
		}
		expect(segments.at(-1)?.endedAt).toBeNull()

		const { events } = await caller.assetSheet.listEvents({ ...input, kinds: ['dispatch'] })
		expect(events.map((event) => event.code)).toEqual([
			'DISPATCH_ARRIVED',
			'DISPATCH_SEEN',
			'DISPATCH_SENT',
		])
		expect(events[0]).toMatchObject({
			destination: { kind: 'poi', id: poi.id, name: 'Poste de secours' },
			actorName: expect.any(String),
		})
		const all = await caller.assetSheet.listEvents(input)
		const codes = all.events.map((event) => event.code)
		// Across kinds, most recent first: « Disponible » by hand, then the arrival.
		expect(codes.indexOf('STATUS_CHANGED')).toBeLessThan(codes.indexOf('DISPATCH_ARRIVED'))
		expect(codes.indexOf('DISPATCH_SENT')).toBeLessThan(codes.indexOf('CREW_ARRIVED'))
		expect(codes.at(-1)).toBe('ASSET_CREATED')
		const times = all.events.map((event) => event.at.getTime())
		expect(times).toEqual([...times].sort((a, b) => b - a))
	})

	it('a Dépêche replaced by another is no cancellation; an unassign is one', async () => {
		const { caller, ctx, operation, asset } = await setUp()
		const poiTypeId = await defaultPoiTypeId(ctx, operation.id)
		const poi = (name: string, lon: number) =>
			caller.poi.create({ operationId: operation.id, name, poiTypeId, lat: 48.85, lon })
		const first = await poi('A', 2.35)
		const second = await poi('B', 2.36)
		const startedAt = new Date()
		await step()
		await caller.poiAssignment.assign({ poiId: first.id, assetId: asset.id })
		await step()
		const redirect = await caller.poiAssignment.assign({ poiId: second.id, assetId: asset.id })
		await settle()
		const input = { operationId: operation.id, assetId: asset.id }
		const span = {
			since: new Date(startedAt.getTime() - 60_000),
			until: new Date(Date.now() + 60_000),
		}

		const redirected = await caller.assetSheet.listEvents({ ...input, kinds: ['dispatch'] })
		expect(redirected.events.map((event) => event.code)).toEqual(['DISPATCH_SENT', 'DISPATCH_SENT'])
		const enRoute = await caller.assetSheet.statusSegments({ ...input, ...span })
		expect(enRoute.map((segment) => segment.status?.code)).toEqual(['active', 'en_route'])

		await step()
		await caller.poiAssignment.unassign({ id: redirect.id })
		await settle()
		const cancelled = await caller.assetSheet.listEvents({ ...input, kinds: ['dispatch'] })
		expect(cancelled.events[0]).toMatchObject({
			code: 'DISPATCH_CANCELLED',
			dispatchId: redirect.id,
		})
		const freed = await caller.assetSheet.statusSegments({ ...input, ...span })
		expect(freed.map((segment) => segment.status?.code)).toEqual([
			'active',
			'en_route',
			'available',
		])
	})

	it('a Membre of another Organization does not get the messages of a fil not open to them', async () => {
		const { caller, operation, asset } = await setUp()
		await caller.message.send({
			operationId: operation.id,
			targetType: 'asset',
			targetAssetId: asset.id,
			text: 'Point de situation',
		})
		const otherOrg = await createOrganizationAs((await signUpAndAuthenticate()).ctx)
		const outsider = await joinOperation(operation.id, 'MEMBER', otherOrg.id)
		const input = { operationId: operation.id, assetId: asset.id, kinds: ['message' as const] }

		const mine = await caller.assetSheet.listEvents(input)
		expect(mine.events).toMatchObject([
			{ code: 'MESSAGE', text: 'Point de situation', authorName: expect.any(String) },
		])
		await expect(outsider.caller.assetSheet.listEvents(input)).resolves.toEqual({
			events: [],
			nextCursor: null,
		})
	})

	it('pagination neither loses nor repeats a line, with equal instants and an event in between', async () => {
		const { caller, userId, org, operation, asset } = await setUp()
		const base = Date.now() - 60 * 60_000
		const sameInstant = new Date(base)
		const write = (at: Date, text: string) =>
			messageAt({
				operationId: operation.id,
				assetId: asset.id,
				authorId: userId,
				organizationId: org.id,
				at,
				text,
			})
		for (let k = 0; k < 7; k++) await write(sameInstant, `tie ${k}`)
		for (let k = 0; k < 5; k++) await write(new Date(base - (k + 1) * 60_000), `older ${k}`)
		// Two departures at the very instant of the messages: a tie across two sources.
		const crewStart = new Date(base - 2 * 60 * 60_000)
		for (let k = 0; k < 2; k++) {
			await db.insert(assignments).values({
				id: crypto.randomUUID(),
				operationId: operation.id,
				userId,
				assetId: asset.id,
				startedAt: crewStart,
				endedAt: sameInstant,
			})
		}
		const kinds = ['message' as const, 'crew' as const]
		const input = { operationId: operation.id, assetId: asset.id, kinds }

		const seen: AssetSheetEvent[] = []
		let page = await caller.assetSheet.listEvents({ ...input, limit: 4 })
		seen.push(...page.events)
		// A message arrives between two pages: it is newer, the next pages do not show it.
		await write(new Date(), 'new')
		while (page.nextCursor) {
			page = await caller.assetSheet.listEvents({
				...input,
				limit: 4,
				cursor: {
					at: page.nextCursor.at.toISOString() as unknown as Date,
					id: page.nextCursor.id,
				},
			})
			seen.push(...page.events)
		}
		const labels = seen.map((event) => (event.code === 'MESSAGE' ? event.text : event.code))
		expect(new Set(seen.map((event) => event.id)).size).toBe(15)
		expect(seen.slice(0, 9).every((event) => event.at.getTime() === base)).toBe(true)
		expect(labels.slice(0, 9).filter((label) => label === 'CREW_LEFT')).toHaveLength(2)
		expect(labels.slice(9)).toEqual([
			'older 0',
			'older 1',
			'older 2',
			'older 3',
			'older 4',
			'CREW_ARRIVED',
		])
		expect(labels).not.toContain('new')
	})

	it('getPerson: a Membre gets no e-mail nor past battery, an Observateur no previous Moyens', async () => {
		const { caller, userId, org, operation, asset } = await setUp()
		await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
		for (const [k, level] of [90, 80].entries()) {
			await db.insert(positions).values({
				id: crypto.randomUUID(),
				operationId: operation.id,
				userId,
				assetId: asset.id,
				lat: 48.85,
				lon: 2.35,
				accuracy: 8,
				batteryLevel: level,
				capturedAt: new Date(Date.now() - (2 - k) * 60_000),
			})
		}
		const input = { operationId: operation.id, userId }

		const asAdmin = await caller.assetSheet.getPerson(input)
		expect(asAdmin).toMatchObject({
			role: 'ADMIN',
			lastPosition: { accuracy: 8, batteryLevel: 80 },
			assets: [{ assetId: asset.id, endedAt: null }],
			email: expect.stringContaining('@'),
			batteryHistory: [{ level: 90 }, { level: 80 }],
		})

		const member = await joinOperation(operation.id, 'MEMBER', org.id)
		const asMember = await member.caller.assetSheet.getPerson(input)
		expect(asMember).toMatchObject({ email: null, batteryHistory: null, assets: [{}] })
		expect(asMember.lastPosition?.batteryLevel).toBe(80)

		const observer = await joinOperation(operation.id, 'OBSERVER', org.id)
		const asObserver = await observer.caller.assetSheet.getPerson(input)
		expect(asObserver).toMatchObject({ assets: null, email: null, batteryHistory: null })
		await expect(
			observer.caller.assetSheet.listEvents({ operationId: operation.id, assetId: asset.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('an anonymized person makes no read fail', async () => {
		const { caller, org, operation, asset } = await setUp()
		const crew = await joinOperation(operation.id, 'MEMBER', org.id)
		await caller.assignment.assign({
			operationId: operation.id,
			userId: crew.userId,
			assetId: asset.id,
		})
		await crew.caller.message.send({
			operationId: operation.id,
			targetType: 'asset',
			targetAssetId: asset.id,
			text: 'Arrivés',
		})
		await caller.assignment.unassign({ operationId: operation.id, userId: crew.userId })
		await settle()
		// Anonymization: the account goes, its rows lose their `userId`.
		await db.delete(sessions).where(eq(sessions.userId, crew.userId))
		await db.delete(operationMembers).where(eq(operationMembers.userId, crew.userId))
		await db.delete(users).where(eq(users.id, crew.userId))

		const input = { operationId: operation.id, assetId: asset.id }
		const { events } = await caller.assetSheet.listEvents(input)
		expect(events).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ code: 'MESSAGE', authorName: null }),
				expect.objectContaining({ code: 'CREW_LEFT', userId: null, name: null }),
				expect.objectContaining({
					code: 'CREW_ARRIVED',
					people: [{ userId: null, name: null }],
				}),
			]),
		)
		await expect(
			caller.assetSheet.statusSegments({
				...input,
				since: new Date(Date.now() - 60 * 60_000),
				until: new Date(),
			}),
		).resolves.toHaveLength(1)
	})

	it('readings again after a gap are an event, but not after a Pause', async () => {
		const { caller, operation, asset } = await setUp()
		const now = Date.now()
		const reading = (at: number, metersEast: number) => ({
			id: crypto.randomUUID(),
			assetId: asset.id,
			operationId: operation.id,
			lat: 48.85,
			lon: 2.35 + metersEast / 73_000,
			capturedAt: new Date(at),
			computedAt: new Date(),
		})
		const ago = (minutes: number) => now - minutes * 60_000
		// 14 minutes and ~490 m without a reading: a gap.
		await db
			.insert(assetPositionHistory)
			.values([
				reading(ago(60), 0),
				reading(ago(59), 10),
				reading(ago(45), 500),
				reading(ago(44), 510),
			])
		const statuses = await caller.assetStatus.list({ operationId: operation.id })
		const pick = (code: string) => statuses.find((status) => status.code === code)?.id as string
		await caller.asset.update({ id: asset.id, statusId: pick('unavailable') })
		await settle()
		// The next reading comes during the Pause: no event for that silence.
		await db.insert(assetPositionHistory).values([reading(Date.now() + 1000, 2000)])

		const { events } = await caller.assetSheet.listEvents({
			operationId: operation.id,
			assetId: asset.id,
			kinds: ['status'],
		})
		const resumed = events.filter((event) => event.code === 'POSITIONS_RESUMED')
		expect(resumed).toHaveLength(1)
		expect(resumed[0]).toMatchObject({ at: new Date(ago(45)), lostAt: new Date(ago(59)) })
	})

	it('refuses a public link', async () => {
		const { ctx, caller, org } = await setUp()
		const training = await caller.operation.create({
			name: 'Exercice fiche',
			owningOrganizationId: org.id,
			type: 'TRAINING',
		})
		const link = await caller.operationPublicLink.create({
			operationId: training.id,
			label: 'Mairie',
		})
		const sessionId = crypto.randomUUID()
		await db.insert(sessions).values({
			id: sessionId,
			token: crypto.randomUUID(),
			userId: link.serviceUserId,
			expiresAt: new Date(Date.now() + 60_000),
			createdAt: new Date(),
			updatedAt: new Date(),
		})
		const [session] = await db.select().from(sessions).where(eq(sessions.id, sessionId))
		const [user] = await db.select().from(users).where(eq(users.id, link.serviceUserId))
		const visitor = createCaller({
			session: { session: session as unknown as Session, user: user as unknown as User },
		} satisfies Context)
		const adminId = ctx.session?.user.id as string
		await expect(
			visitor.assetSheet.getPerson({ operationId: training.id, userId: adminId }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		const trainingAsset = await caller.asset.create({
			name: 'Binôme 1',
			assetTypeId: await defaultAssetTypeId(ctx, training.id),
			organizationId: org.id,
			operationId: training.id,
			statusId: (await caller.assetStatus.list({ operationId: training.id }))[0]?.id as string,
		})
		const assetInput = { operationId: training.id, assetId: trainingAsset.id }
		await expect(visitor.assetSheet.listEvents(assetInput)).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
		await expect(
			visitor.assetSheet.statusSegments({
				...assetInput,
				since: new Date(Date.now() - 60_000),
				until: new Date(),
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})
})
