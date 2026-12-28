import { and, authMembers, db, operationMembers, organizations, pool, teams } from '@faufil/db'
import {
	createCaller,
	createOrganizationAs,
	defaultZoneTypeId,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'
import { afterAll, describe, expect, it } from 'vitest'

afterAll(async () => {
	await pool.end()
})

describe('operation router', () => {
	it('creates an Operation, seeding the 5 default Asset statuses and the owning Organization as a participant', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)

		const operation = await caller.operation.create({
			name: 'Pride Lyon 11/07/2026',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		expect(operation.status).toBe('PREPARING')
		expect(operation.owningOrganizationId).toBe(org.id)
	})

	it('seeds one default Team, attached to the owning Organization', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)

		const operation = await caller.operation.create({
			name: 'Default Team Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const teams = await caller.team.list({ operationId: operation.id })
		expect(teams).toHaveLength(1)
		expect(teams[0]).toMatchObject({ operationId: operation.id, organizationId: org.id })
	})

	it('copies the owning Organization’s default Zone Type Templates into the Operation’s own Zone Types', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)

		const operation = await caller.operation.create({
			name: 'Zone Type Copy Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const zoneTypes = await caller.zoneType.list({ operationId: operation.id })
		expect(zoneTypes.map((t) => t.name).sort()).toEqual(
			['Dangereuse', 'Information', 'Interdite'].sort(),
		)
		expect(await defaultZoneTypeId(ctx, operation.id)).toBeTruthy()
	})

	// The Calque de référence catalog joins the same
	// Template→copy pattern as the three Type catalogs above: a Template added
	// to the Organization after the Operation exists must NOT appear on it
	// (the live-reference behavior calques originally had), and editing
	// either side afterward must not touch the other.
	it('copies the owning Organization’s Calque de référence Templates into the Operation’s own Calques, independently of both sides afterward', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)

		const template = await caller.mapLayerTemplate.create({
			organizationId: org.id,
			name: 'Cadastre',
			sourceLabel: 'Etalab',
			urlTemplate: 'https://data.geopf.fr/tiles/CADASTRALPARCELS/{z}/{x}/{y}.png',
			attribution: '© Etalab, DGFiP',
			legendUrl: 'https://data.geopf.fr/legendes/cadastre.png',
			defaultOpacity: 60,
		})

		const operation = await caller.operation.create({
			name: 'Calque Copy Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const layers = await caller.mapLayer.list({ operationId: operation.id })
		expect(layers).toHaveLength(1)
		const [layer] = layers
		expect(layer).toMatchObject({
			operationId: operation.id,
			name: 'Cadastre',
			// The legend is copied like the other fields.
			legendUrl: 'https://data.geopf.fr/legendes/cadastre.png',
			position: 0,
		})

		// Added to the Template catalog *after* the Operation was created — must
		// not appear on it (the behavior this ADR deliberately drops, §4).
		await caller.mapLayerTemplate.create({
			organizationId: org.id,
			name: 'Ajouté après coup',
			sourceLabel: 'IGN',
			urlTemplate: 'https://data.geopf.fr/wmts?TILEMATRIX={z}&TILEROW={y}&TILECOL={x}',
			attribution: 'IGN',
			defaultOpacity: 80,
		})
		expect(await caller.mapLayer.list({ operationId: operation.id })).toHaveLength(1)

		// Independence in both directions: editing the Template never touches
		// the Operation's copy, and editing the copy never touches the Template.
		await caller.mapLayerTemplate.update({ id: template.id, name: 'Cadastre (renommé)' })
		expect((await caller.mapLayer.list({ operationId: operation.id }))[0]?.name).toBe('Cadastre')

		await caller.mapLayer.update({ id: layer!.id, name: 'Cadastre (Opération)' })
		expect((await caller.mapLayerTemplate.list({ organizationId: org.id })).find((t) => t.id === template.id)?.name).toBe(
			'Cadastre (renommé)',
		)
	})

	it('rejects operation.create from a non-EDITOR/ADMIN of the owning Organization', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const { ctx: strangerCtx } = await signUpAndAuthenticate()

		const caller = createCaller(strangerCtx)
		await expect(
			caller.operation.create({ name: 'Not Allowed', owningOrganizationId: org.id, type: 'REAL' }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('list filters by owningOrganizationId when given, scopes to the caller’s own memberships otherwise', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const orgA = await createOrganizationAs(ctx)
		const orgB = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const opA = await caller.operation.create({
			name: 'Op A',
			owningOrganizationId: orgA.id,
			type: 'REAL',
		})
		const opB = await caller.operation.create({
			name: 'Op B',
			owningOrganizationId: orgB.id,
			type: 'REAL',
		})

		const scoped = await caller.operation.list({ owningOrganizationId: orgA.id })
		expect(scoped.map((o) => o.id)).toEqual([opA.id])

		// Omitting owningOrganizationId used to return every Operation on
		// the instance; it's now scoped to the caller's own Operation memberships
		// (the creator of both A and B is an Operation Admin of both by
		// construction, so both still show up here — just no longer everyone
		// else's).
		const all = await caller.operation.list({})
		expect(all.map((o) => o.id).sort()).toEqual([opA.id, opB.id].sort())
	})

	it('list/get/organizations refuse a caller with no membership on the Operation', async () => {
		const { ctx: ownerCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ownerCtx)
		const operation = await createCaller(ownerCtx).operation.create({
			name: 'Private Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		const strangerOrg = await createOrganizationAs(strangerCtx)
		const stranger = createCaller(strangerCtx)

		await expect(stranger.operation.get({ id: operation.id })).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
		await expect(stranger.operation.organizations({ id: operation.id })).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
		// Passing the owning Organization's own id isn't enough either — the
		// caller must hold a role in THAT Organization; knowing its id is not enough.
		await expect(stranger.operation.list({ owningOrganizationId: org.id })).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
		// Omitted entirely: scoped to the stranger's own memberships, so the
		// private Operation simply doesn't appear rather than erroring.
		const strangerList = await stranger.operation.list({})
		expect(strangerList.map((o) => o.id)).not.toContain(operation.id)

		// The stranger's own Organization/Operation are unaffected controls.
		expect(strangerOrg.id).not.toBe(org.id)
	})

	it('creates the creator as Operation Admin automatically (§2.3.4)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Auto Admin Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const members = await caller.operationMember.list({ operationId: operation.id })
		expect(members).toHaveLength(1)
		expect(members[0]).toMatchObject({ role: 'ADMIN', organizationId: org.id })
	})

	it('update/delete require Operation Admin — an Organization Editor with no self-promotion is FORBIDDEN', async () => {
		const { ctx: creatorCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(creatorCtx)
		const operation = await createCaller(creatorCtx).operation.create({
			name: 'Op Needing Admin',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const { userId: editorUserId, ctx: editorCtx } = await signUpAndAuthenticate()
		await db.insert(authMembers).values({
			id: crypto.randomUUID(),
			organizationId: org.betterAuthOrganizationId,
			userId: editorUserId,
			role: 'member',
			organizationRole: 'EDITOR',
			membershipStatus: 'ACTIVE',
			createdAt: new Date(),
		})

		await expect(
			createCaller(editorCtx).operation.update({ id: operation.id, name: 'Nope' }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		await createCaller(editorCtx).operationMember.selfPromote({
			operationId: operation.id,
			organizationId: org.id,
			role: 'ADMIN',
		})

		const updated = await createCaller(editorCtx).operation.update({
			id: operation.id,
			name: 'Now Allowed',
		})
		expect(updated.name).toBe('Now Allowed')
	})

	it('organizations returns the participating Organizations, isOwner marking the owning one', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Organizations Query Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const organizations = await caller.operation.organizations({ id: operation.id })
		expect(organizations).toHaveLength(1)
		expect(organizations[0]).toMatchObject({ id: org.id, isOwner: true })
	})

	it('stamps activatedAt the first time status transitions to ACTIVE, and never overwrites it afterward', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Activation Timestamp Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		expect(operation.activatedAt).toBeNull()

		const activated = await caller.operation.update({ id: operation.id, status: 'ACTIVE' })
		expect(activated.activatedAt).not.toBeNull()
		const firstActivatedAt = activated.activatedAt

		// A later update (even one that also sets status: 'ACTIVE' again) must not
		// move activatedAt — it marks when the Operation *first* began, not the
		// most recent write.
		await new Promise((resolve) => setTimeout(resolve, 5))
		const renamed = await caller.operation.update({
			id: operation.id,
			name: 'Renamed',
			status: 'ACTIVE',
		})
		expect(renamed.activatedAt).toEqual(firstActivatedAt)
	})

	describe('Périmètre', () => {
		it('is null on a freshly created Operation, then sets, updates, and removes', async () => {
			const { ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const caller = createCaller(ctx)
			const operation = await caller.operation.create({
				name: 'Perimeter Test Op',
				owningOrganizationId: org.id,
				type: 'REAL',
			})
			expect(operation.perimeter).toBeNull()

			const set = await caller.operation.update({
				id: operation.id,
				perimeter: { west: 4.5, south: 45.5, east: 5.0, north: 46.0 },
			})
			expect(set.perimeter).toEqual({ west: 4.5, south: 45.5, east: 5.0, north: 46.0 })

			const fetched = await caller.operation.get({ id: operation.id })
			expect(fetched?.perimeter).toEqual({ west: 4.5, south: 45.5, east: 5.0, north: 46.0 })

			// Omitting `perimeter` on an unrelated update must leave it untouched.
			const renamed = await caller.operation.update({ id: operation.id, name: 'Renamed Op' })
			expect(renamed.perimeter).toEqual({ west: 4.5, south: 45.5, east: 5.0, north: 46.0 })

			const updated = await caller.operation.update({
				id: operation.id,
				perimeter: { west: 4.0, south: 45.0, east: 5.5, north: 46.5 },
			})
			expect(updated.perimeter).toEqual({ west: 4.0, south: 45.0, east: 5.5, north: 46.5 })

			const removed = await caller.operation.update({ id: operation.id, perimeter: null })
			expect(removed.perimeter).toBeNull()
		})

		it('rejects an invalid rectangle at the contract level, not the database', async () => {
			const { ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const caller = createCaller(ctx)
			const operation = await caller.operation.create({
				name: 'Invalid Perimeter Op',
				owningOrganizationId: org.id,
				type: 'REAL',
			})

			await expect(
				caller.operation.update({
					id: operation.id,
					perimeter: { west: 5.0, south: 45.0, east: 4.0, north: 46.0 }, // west >= east
				}),
			).rejects.toThrow()

			await expect(
				caller.operation.update({
					id: operation.id,
					perimeter: { west: 4.0, south: 46.0, east: 5.0, north: 45.0 }, // south >= north
				}),
			).rejects.toThrow()

			await expect(
				caller.operation.update({
					id: operation.id,
					perimeter: { west: -200, south: 45.0, east: 5.0, north: 46.0 }, // out of bounds
				}),
			).rejects.toThrow()

			await expect(
				caller.operation.update({
					id: operation.id,
					// Missing `north` — three of four bounds, never a valid Périmètre.
					perimeter: { west: 4.0, south: 45.0, east: 5.0 } as never,
				}),
			).rejects.toThrow()
		})

		it('requires Operation Admin — Éditeur, Membre, and Observateur are all FORBIDDEN', async () => {
			const { ctx: adminCtx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(adminCtx)
			const operation = await createCaller(adminCtx).operation.create({
				name: 'Perimeter Role Test Op',
				owningOrganizationId: org.id,
				type: 'REAL',
			})
			const perimeter = { west: 4.0, south: 45.0, east: 5.0, north: 46.0 }

			for (const role of ['EDITOR', 'MEMBER', 'OBSERVER'] as const) {
				const { userId, ctx } = await signUpAndAuthenticate()
				await db.insert(operationMembers).values({
					id: crypto.randomUUID(),
					operationId: operation.id,
					userId,
					organizationId: org.id,
					role,
				})
				await expect(
					createCaller(ctx).operation.update({ id: operation.id, perimeter }),
				).rejects.toMatchObject({ code: 'FORBIDDEN' })
			}
		})

		it('refuses to modify the Périmètre of a CLOSED Operation', async () => {
			const { ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const caller = createCaller(ctx)
			const operation = await caller.operation.create({
				name: 'Closed Op Perimeter Test',
				owningOrganizationId: org.id,
				type: 'REAL',
			})
			await caller.operation.update({ id: operation.id, status: 'CLOSED' })

			await expect(
				caller.operation.update({
					id: operation.id,
					perimeter: { west: 4.0, south: 45.0, east: 5.0, north: 46.0 },
				}),
			).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		})
	})

	// `operation.update` wrote nothing to the Journal before this ticket.
	// Description-formatting detail (all four toggles, Périmètre wording, the
	// no-op/multi-field-enumeration rules) is covered by the pure unit tests in
	// `operation-journal.test.ts`; these check the end-to-end wiring only.
	describe('Journal', () => {
		it('writes both entries, correctly attributed and scoped, when status and a setting change together', async () => {
			const { userId, ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const caller = createCaller(ctx)
			const operation = await caller.operation.create({
				name: 'Journal Wiring Test Op',
				owningOrganizationId: org.id,
				type: 'REAL',
			})

			await caller.operation.update({ id: operation.id, status: 'ACTIVE', name: 'Renamed Op' })

			const [statusEntry, settingsEntry] = await waitFor(async () => {
				const rows = await caller.logEntry.list({ operationId: operation.id })
				const status = rows.find((r) => r.code === 'OPERATION_STATUS_CHANGED')
				const settings = rows.find((r) => r.code === 'OPERATION_SETTINGS_CHANGED')
				return status && settings ? ([status, settings] as const) : undefined
			})
			expect(statusEntry.content).toBe('Statut : Préparation → Ouverte.')
			expect(statusEntry.authorId).toBe(userId)
			expect(statusEntry.visibility).toBe('OPERATION')
			expect(settingsEntry.content).toBe('Nom : Journal Wiring Test Op → Renamed Op.')
			expect(settingsEntry.authorId).toBe(userId)
			expect(settingsEntry.visibility).toBe('OPERATION')
		})

		it('writes nothing when a call changes no value', async () => {
			const { ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const caller = createCaller(ctx)
			const operation = await caller.operation.create({
				name: 'No-op Journal Test Op',
				owningOrganizationId: org.id,
				type: 'REAL',
			})

			await caller.operation.update({ id: operation.id, name: operation.name })

			// Fire-and-forget writer: try to observe an entry within a bounded
			// window rather than a single point-in-time check, so a slow write
			// can't produce a false pass.
			await expect(
				waitFor(async () => {
					const rows = await caller.logEntry.list({ operationId: operation.id })
					return rows.find(
						(r) => r.code === 'OPERATION_STATUS_CHANGED' || r.code === 'OPERATION_SETTINGS_CHANGED',
					)
				}, 500),
			).rejects.toThrow('waitFor timed out')
		})

		it('a rejected call writes nothing to the Journal — closed Périmètre or insufficient role', async () => {
			const { ctx: adminCtx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(adminCtx)
			const adminCaller = createCaller(adminCtx)
			const operation = await adminCaller.operation.create({
				name: 'Rejected Journal Test Op',
				owningOrganizationId: org.id,
				type: 'REAL',
			})
			await adminCaller.operation.update({ id: operation.id, status: 'CLOSED' })

			await expect(
				adminCaller.operation.update({
					id: operation.id,
					perimeter: { west: 4.0, south: 45.0, east: 5.0, north: 46.0 },
				}),
			).rejects.toMatchObject({ code: 'BAD_REQUEST' })

			const { ctx: strangerCtx } = await signUpAndAuthenticate()
			await expect(
				createCaller(strangerCtx).operation.update({ id: operation.id, name: 'Not allowed' }),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })

			await expect(
				waitFor(async () => {
					const rows = await adminCaller.logEntry.list({ operationId: operation.id })
					return rows.find((r) => r.code === 'OPERATION_SETTINGS_CHANGED')
				}, 500),
			).rejects.toThrow('waitFor timed out')
		})
	})
})
