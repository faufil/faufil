import { and, db, eq, operationMembers, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'
import {
	createCaller,
	createOrganizationAs,
	defaultPoiTypeId,
	nextEventOfType,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'

import { logSystemEvent } from '../system-journal'

afterAll(async () => {
	await pool.end()
})

describe('poi router', () => {
	it('creates a Point, lists it, updates it, and deletes it', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Poi Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Poste de commandement',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})
		expect(poi.dangerous).toBe(false)

		const listed = await caller.poi.list({ operationId: operation.id })
		expect(listed.map((p) => p.id)).toContain(poi.id)

		const updated = await caller.poi.update({ id: poi.id, dangerous: true })
		expect(updated.dangerous).toBe(true)

		await caller.poi.delete({ id: poi.id })
		const afterDelete = await caller.poi.list({ operationId: operation.id })
		expect(afterDelete.map((p) => p.id)).not.toContain(poi.id)
	})

	// A poiTypeId that doesn't exist used to reach the insert unchecked and
	// fail as an uncaught foreign-key violation (a 500), not a business error.
	it('rejects create with a poiTypeId that does not exist (business error, not a 500)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Poi Unknown Type Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		await expect(
			caller.poi.create({
				operationId: operation.id,
				name: 'Point sans type',
				poiTypeId: crypto.randomUUID(),
				lat: 48.85,
				lon: 2.35,
			}),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
	})

	// A poiTypeId belonging to another Operation's catalog must be refused
	// the same way, even though it's a real row.
	it('rejects create/update with a poiTypeId from a different Operation', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Poi Cross-Op Type Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const otherOperation = await caller.operation.create({
			name: 'Poi Cross-Op Type Op (other)',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const foreignPoiTypeId = await defaultPoiTypeId(ctx, otherOperation.id)

		await expect(
			caller.poi.create({
				operationId: operation.id,
				name: 'Point type étranger',
				poiTypeId: foreignPoiTypeId,
				lat: 48.85,
				lon: 2.35,
			}),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })

		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Point valide',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})
		await expect(
			caller.poi.update({ id: poi.id, poiTypeId: foreignPoiTypeId }),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
	})

	// No GEOCODER_BASE_URL in the test env, so `geocodingProvider`
	// resolves to `unavailableGeocodingProvider`: the same "no geocoder
	// provisioned" degraded path production runs today. Exercises the
	// full wiring (create's unconditional trigger, update's lat/lon-gated one)
	// without needing a live Photon — `PhotonGeocodingProvider`/`reverse()`
	// themselves are covered directly in geocoding.test.ts.
	it('creating or moving a POI never blocks on geocoding, and address stays null without a geocoder configured', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Poi Reverse Geocode Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Point de rassemblement',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})
		// The response returns before the fire-and-forget geocode call even runs.
		expect(poi.address).toBeNull()

		// Give the fire-and-forget write a chance to land, then confirm it settled
		// on null rather than erroring out or leaving something else in flight.
		await waitFor(async () => {
			const [current] = await caller.poi.list({ operationId: operation.id })
			return current ? current : undefined
		})
		const afterCreate = await caller.poi.list({ operationId: operation.id })
		expect(afterCreate.find((p) => p.id === poi.id)?.address).toBeNull()

		const moved = await caller.poi.update({ id: poi.id, lat: 48.86, lon: 2.36 })
		expect(moved.address).toBeNull()
	})

	// The offline outbox resends a creation whose outcome it never learned (app
	// killed between the request leaving and the response arriving). It can only do that
	// safely because the id is fixed before the first attempt.
	describe('client-supplied id makes a resend idempotent', () => {
		it('returns the same POI instead of creating a second one', async () => {
			const { ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const caller = createCaller(ctx)
			const operation = await caller.operation.create({
				name: 'Poi Idempotency Op',
				owningOrganizationId: org.id,
				type: 'REAL',
			})
			const input = {
				id: crypto.randomUUID(),
				operationId: operation.id,
				name: 'Point hors réseau',
				poiTypeId: await defaultPoiTypeId(ctx, operation.id),
				lat: 48.85,
				lon: 2.35,
			}

			const first = await caller.poi.create(input)
			const resent = await caller.poi.create(input)

			expect(resent.id).toBe(first.id)
			const listed = await caller.poi.list({ operationId: operation.id })
			expect(listed.filter((poi) => poi.id === first.id)).toHaveLength(1)
		})

		// A replay must not revert what someone did to the POI in between: it is the same
		// creation reaching us twice, not an edit.
		it('leaves a POI edited since the first attempt untouched', async () => {
			const { ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const caller = createCaller(ctx)
			const operation = await caller.operation.create({
				name: 'Poi Replay Op',
				owningOrganizationId: org.id,
				type: 'REAL',
			})
			const input = {
				id: crypto.randomUUID(),
				operationId: operation.id,
				name: 'Nom d’origine',
				poiTypeId: await defaultPoiTypeId(ctx, operation.id),
				lat: 48.85,
				lon: 2.35,
			}
			const created = await caller.poi.create(input)
			await caller.poi.update({ id: created.id, name: 'Renommé au PC' })

			const resent = await caller.poi.create(input)

			expect(resent.name).toBe('Renommé au PC')
		})

		// A client-chosen key must never become a way to read arbitrary POIs by guessing
		// ids: the door was checked against the *requested* Operation, not the existing
		// row's.
		it('refuses an id that belongs to another Operation’s POI', async () => {
			const { ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const caller = createCaller(ctx)
			const first = await caller.operation.create({
				name: 'Poi Conflict Op A',
				owningOrganizationId: org.id,
				type: 'REAL',
			})
			const second = await caller.operation.create({
				name: 'Poi Conflict Op B',
				owningOrganizationId: org.id,
				type: 'REAL',
			})
			const existing = await caller.poi.create({
				operationId: first.id,
				name: 'Chez A',
				poiTypeId: await defaultPoiTypeId(ctx, first.id),
				lat: 48.85,
				lon: 2.35,
			})

			await expect(
				caller.poi.create({
					id: existing.id,
					operationId: second.id,
					name: 'Tentative depuis B',
					poiTypeId: await defaultPoiTypeId(ctx, second.id),
					lat: 48.9,
					lon: 2.4,
				}),
			).rejects.toMatchObject({ code: 'CONFLICT' })
		})
	})

	it('rejects create from a Member when fieldPoiCreationEnabled is disabled', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const adminCaller = createCaller(adminCtx)
		const operation = await adminCaller.operation.create({
			name: 'Poi Auth Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		await adminCaller.operation.update({ id: operation.id, fieldPoiCreationEnabled: false })

		const { ctx: memberCtx, userId: memberUserId } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: memberUserId,
			organizationId: org.id,
			role: 'MEMBER',
		})

		await expect(
			createCaller(memberCtx).poi.create({
				operationId: operation.id,
				name: 'Zone sinistrée',
				poiTypeId: await defaultPoiTypeId(adminCtx, operation.id),
				lat: 48.85,
				lon: 2.35,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	describe('field door', () => {
		async function setUpMember(role: 'MEMBER' | 'OBSERVER' | 'ACTEUR' = 'MEMBER') {
			const { ctx: adminCtx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(adminCtx)
			const adminCaller = createCaller(adminCtx)
			const operation = await adminCaller.operation.create({
				name: 'Field POI Creation Test Op',
				owningOrganizationId: org.id,
				type: 'REAL',
			})
			const poiTypeId = await defaultPoiTypeId(adminCtx, operation.id)

			const { ctx: memberCtx, userId: memberUserId } = await signUpAndAuthenticate()
			await db.insert(operationMembers).values({
				id: crypto.randomUUID(),
				operationId: operation.id,
				userId: memberUserId,
				organizationId: org.id,
				role,
			})

			return { adminCaller, org, operation, poiTypeId, memberCtx, memberUserId }
		}

		it('allows create from a Member by default (fieldPoiCreationEnabled defaults true), stamping createdByUserId', async () => {
			const { operation, poiTypeId, memberCtx, memberUserId } = await setUpMember()

			const poi = await createCaller(memberCtx).poi.create({
				operationId: operation.id,
				name: 'Point signalé par le terrain',
				poiTypeId,
				lat: 48.85,
				lon: 2.35,
				dangerous: true,
			})
			expect(poi.createdByUserId).toBe(memberUserId)
			expect(poi.dangerous).toBe(true)
		})

		it('rejects create from an Observateur regardless of fieldPoiCreationEnabled', async () => {
			const { operation, poiTypeId, memberCtx } = await setUpMember('OBSERVER')

			await expect(
				createCaller(memberCtx).poi.create({
					operationId: operation.id,
					name: 'Zone sinistrée',
					poiTypeId,
					lat: 48.85,
					lon: 2.35,
				}),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })
		})

		// An ACTEUR takes the same field-creation door as a Membre.
		it('allows create from an ACTEUR through the field door, same as a Membre', async () => {
			const { operation, poiTypeId, memberCtx, memberUserId } = await setUpMember('ACTEUR')

			const poi = await createCaller(memberCtx).poi.create({
				operationId: operation.id,
				name: 'Point signalé par un Acteur',
				poiTypeId,
				lat: 48.85,
				lon: 2.35,
			})
			expect(poi.createdByUserId).toBe(memberUserId)
		})

		it('still emits the POI_CREATED Journal entry and poi.created realtime event through the field door (non-regression)', async () => {
			const { operation, poiTypeId, memberCtx } = await setUpMember()
			const memberCaller = createCaller(memberCtx)

			const subscription = await memberCaller.realtime.subscribeField({ operationId: operation.id })
			const iterator = subscription[Symbol.asyncIterator]()
			const nextEvent = nextEventOfType(iterator, 'poi.created')

			const poi = await memberCaller.poi.create({
				operationId: operation.id,
				name: 'Point signalé par le terrain',
				poiTypeId,
				lat: 48.85,
				lon: 2.35,
			})
			expect(await nextEvent).toMatchObject({ type: 'poi.created', id: poi.id })
			await iterator.return?.()

			// poi.create's logSystemEvent call is fire-and-forget (see system-journal.ts's
			// own comment) — its write can still be in flight once poi.create
			// resolves, so poll rather than assuming it has already landed.
			const entries = await waitFor(async () => {
				const rows = await memberCaller.logEntry.list({ operationId: operation.id })
				return rows.some((row) => row.code === 'POI_CREATED' && row.targetId === poi.id)
					? rows
					: undefined
			})
			expect(entries).toContainEqual(
				expect.objectContaining({ code: 'POI_CREATED', targetId: poi.id }),
			)
		})

		it("lets the field door's own creator update and delete their own POI", async () => {
			const { operation, poiTypeId, memberCtx } = await setUpMember()
			const memberCaller = createCaller(memberCtx)

			const poi = await memberCaller.poi.create({
				operationId: operation.id,
				name: 'Point signalé par le terrain',
				poiTypeId,
				lat: 48.85,
				lon: 2.35,
			})

			const updated = await memberCaller.poi.update({ id: poi.id, dangerous: true })
			expect(updated.dangerous).toBe(true)

			await memberCaller.poi.delete({ id: poi.id })
			const afterDelete = await memberCaller.poi.list({ operationId: operation.id })
			expect(afterDelete.map((p) => p.id)).not.toContain(poi.id)
		})

		it('rejects a Member updating/deleting a POI created by someone else (PC or another Member)', async () => {
			const { adminCaller, org, operation, poiTypeId, memberCtx } = await setUpMember()

			// PC-created (createdByUserId null) — Member has no ownership door here,
			// falls back to needing Admin/Éditeur, which they aren't.
			const pcPoi = await adminCaller.poi.create({
				operationId: operation.id,
				name: 'Poste de secours',
				poiTypeId,
				lat: 48.85,
				lon: 2.35,
			})
			await expect(
				createCaller(memberCtx).poi.update({ id: pcPoi.id, dangerous: true }),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })
			await expect(createCaller(memberCtx).poi.delete({ id: pcPoi.id })).rejects.toMatchObject({
				code: 'FORBIDDEN',
			})

			// Another Member's own field-created POI — same rejection, ownership
			// doesn't extend to a peer's POI just because both are Members.
			const { ctx: otherMemberCtx, userId: otherMemberUserId } = await signUpAndAuthenticate()
			await db.insert(operationMembers).values({
				id: crypto.randomUUID(),
				operationId: operation.id,
				userId: otherMemberUserId,
				organizationId: org.id,
				role: 'MEMBER',
			})
			const otherMemberPoi = await createCaller(otherMemberCtx).poi.create({
				operationId: operation.id,
				name: "Point d'un autre membre",
				poiTypeId,
				lat: 48.86,
				lon: 2.36,
			})
			await expect(
				createCaller(memberCtx).poi.update({ id: otherMemberPoi.id, dangerous: true }),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })
		})

		// The creator's right lasts only while they are still at least Membre.
		it('refuses the creator once demoted to Observateur, then once removed from the Operation', async () => {
			const { operation, poiTypeId, memberCtx, memberUserId } = await setUpMember()
			const memberCaller = createCaller(memberCtx)
			const poi = await memberCaller.poi.create({
				operationId: operation.id,
				name: 'Point signalé par le terrain',
				poiTypeId,
				lat: 48.85,
				lon: 2.35,
			})
			const membership = and(
				eq(operationMembers.operationId, operation.id),
				eq(operationMembers.userId, memberUserId),
			)

			await db.update(operationMembers).set({ role: 'OBSERVER' }).where(membership)
			await expect(memberCaller.poi.update({ id: poi.id, dangerous: true })).rejects.toMatchObject({
				code: 'FORBIDDEN',
			})
			await expect(memberCaller.poi.delete({ id: poi.id })).rejects.toMatchObject({
				code: 'FORBIDDEN',
			})

			await db.delete(operationMembers).where(membership)
			await expect(memberCaller.poi.update({ id: poi.id, dangerous: true })).rejects.toMatchObject({
				code: 'FORBIDDEN',
			})
			await expect(memberCaller.poi.delete({ id: poi.id })).rejects.toMatchObject({
				code: 'FORBIDDEN',
			})
		})
	})
})

describe('POI dangerous default from POI Type', () => {
	it('copies a POI Type Template dangerous default into the Operation copy at operation.create', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)

		await caller.poiTypeTemplate.create({
			organizationId: org.id,
			name: 'Périmètre dangereux',
			icon: 'AlertTriangle',
			color: '#f59e0b',
			dangerous: true,
		})

		const operation = await caller.operation.create({
			name: 'Snapshot Copy Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const poiTypes = await caller.poiType.list({ operationId: operation.id })
		const copied = poiTypes.find((pt) => pt.name === 'Périmètre dangereux')
		expect(copied?.dangerous).toBe(true)
		// Among the seeded defaults only « Zone dangereuse » is dangerous.
		const dangerousNames = poiTypes.filter((pt) => pt.dangerous).map((pt) => pt.name)
		expect(dangerousNames.sort()).toEqual(['Périmètre dangereux', 'Zone dangereuse'])
	})

	it('seeds poi.create from the chosen POI Type default when dangerous is omitted, and lets an explicit value override', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'POI Inherit Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const dangerousType = await caller.poiType.create({
			operationId: operation.id,
			name: 'Zone dangereuse',
			icon: 'AlertTriangle',
			color: '#f59e0b',
			dangerous: true,
		})

		// Omitted → inherits the Type's default (true).
		const inherited = await caller.poi.create({
			operationId: operation.id,
			name: 'Point hérité',
			poiTypeId: dangerousType.id,
			lat: 48.85,
			lon: 2.35,
		})
		expect(inherited.dangerous).toBe(true)

		// Explicit false → overrides the dangerous Type.
		const overridden = await caller.poi.create({
			operationId: operation.id,
			name: 'Fausse alerte',
			poiTypeId: dangerousType.id,
			lat: 48.86,
			lon: 2.36,
			dangerous: false,
		})
		expect(overridden.dangerous).toBe(false)

		// A non-dangerous Type seeds false when omitted.
		const safeType = await caller.poiType.create({
			operationId: operation.id,
			name: 'Poste de secours',
			icon: 'Cross',
			color: '#22c55e',
		})
		const safe = await caller.poi.create({
			operationId: operation.id,
			name: 'Point sûr',
			poiTypeId: safeType.id,
			lat: 48.87,
			lon: 2.37,
		})
		expect(safe.dangerous).toBe(false)
	})

	it('does not retro-change already-placed POIs when the POI Type default is edited (snapshot)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'POI Snapshot Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const poiType = await caller.poiType.create({
			operationId: operation.id,
			name: 'Catégorie neutre',
			icon: 'MapPin',
			color: '#3b82f6',
		})
		const placed = await caller.poi.create({
			operationId: operation.id,
			name: 'Point figé',
			poiTypeId: poiType.id,
			lat: 48.85,
			lon: 2.35,
		})
		expect(placed.dangerous).toBe(false)

		// Flip the Type's default afterwards.
		await caller.poiType.update({ id: poiType.id, dangerous: true })

		const [reloaded] = (await caller.poi.list({ operationId: operation.id })).filter(
			(p) => p.id === placed.id,
		)
		// Still false: the placed POI is a snapshot, not a live binding.
		expect(reloaded?.dangerous).toBe(false)
	})

	// The read-scoping floor: `list` used to be readable by any
	// logged-in caller who merely knew an operationId, no relationship to the
	// Operation required.
	it('list rejects a caller with no membership on the Operation', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Poi Authz Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		await caller.poi.create({
			operationId: operation.id,
			name: 'Poste de commandement',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})

		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(strangerCtx).poi.list({ operationId: operation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})
})
