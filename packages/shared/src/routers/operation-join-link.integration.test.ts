import {
	and,
	assets,
	authMembers,
	count,
	db,
	eq,
	operationOrganizations,
	organizations,
	pool,
	teams,
} from '@faufil/db'
import { generateId } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'
import {
	anonymousCtx,
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'

import type { User } from 'better-auth'
import { logSystemEvent } from '../system-journal'

afterAll(async () => {
	await pool.end()
})

describe('operationJoinLink router', () => {
	it('is reusable: several different Users can join via the same link without consuming it', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const adminEmail = adminCtx.session?.user.email
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Reusable Join Link Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const link = await createCaller(adminCtx).operationJoinLink.create({
			operationId: operation.id,
			role: 'MEMBER',
			organizationId: org.id,
		})
		expect(link.revokedAt).toBeNull()
		expect(link.createdByEmail).toBe(adminEmail)

		const { ctx: firstJoinerCtx, userId: firstJoinerId } = await signUpAndAuthenticate()
		await createCaller(firstJoinerCtx).operationJoinLink.join({ id: link.id })
		const { ctx: secondJoinerCtx, userId: secondJoinerId } = await signUpAndAuthenticate()
		await createCaller(secondJoinerCtx).operationJoinLink.join({ id: link.id })

		const members = await createCaller(adminCtx).operationMember.list({
			operationId: operation.id,
		})
		const memberIds = members.map((m) => m.userId)
		expect(memberIds).toContain(firstJoinerId)
		expect(memberIds).toContain(secondJoinerId)

		// The link itself is unaffected by having been used.
		const stillActive = await createCaller(adminCtx).operationJoinLink.list({
			operationId: operation.id,
		})
		expect(stillActive.map((l) => l.id)).toContain(link.id)
	})

	// The ACTEUR role is a valid, non-Admin join-link role: it passes the
	// schema + the DB `role <> 'ADMIN'` CHECK, and a joiner lands as an ACTEUR member.
	it('allows ACTEUR on a join link and a joiner becomes an ACTEUR member', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Acteur Join Link Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const link = await createCaller(adminCtx).operationJoinLink.create({
			operationId: operation.id,
			role: 'ACTEUR',
			organizationId: org.id,
		})
		expect(link.role).toBe('ACTEUR')

		const { ctx: joinerCtx, userId: joinerId } = await signUpAndAuthenticate()
		await createCaller(joinerCtx).operationJoinLink.join({ id: link.id })

		const members = await createCaller(adminCtx).operationMember.list({
			operationId: operation.id,
		})
		expect(members.find((m) => m.userId === joinerId)?.role).toBe('ACTEUR')
	})

	// Fetches the (assumed unique) Team of an Organization on an Operation — used to
	// assert against the default Team `operation.create` seeds for the owning Org.
	async function soleTeamId(operationId: string, organizationId: string): Promise<string> {
		const rows = await db
			.select({ id: teams.id })
			.from(teams)
			.where(and(eq(teams.operationId, operationId), eq(teams.organizationId, organizationId)))
		const [row] = rows
		if (!row || rows.length !== 1) throw new Error(`expected exactly one Team, got ${rows.length}`)
		return row.id
	}

	// Joining via a role link that carries an Organization auto-creates a
	// `temporary` personal Moyen (name = the joiner's name) and assigns them to it, so
	// they are immediately active on the map with no PC-side action. Which Team (if any)
	// the Moyen lands in is exercised by the four cardinality tests below.
	it('join auto-creates a temporary Moyen and the joiner is immediately active on the map', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Join Temp Moyen Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const link = await createCaller(adminCtx).operationJoinLink.create({
			operationId: operation.id,
			role: 'ACTEUR',
			organizationId: org.id,
		})

		const { ctx: joinerCtx, userId: joinerId } = await signUpAndAuthenticate()
		await createCaller(joinerCtx).operationJoinLink.join({ id: link.id })

		const active = await createCaller(adminCtx).assignment.listActive({ operationId: operation.id })
		const mine = active.find((a) => a.userId === joinerId)
		expect(mine).toBeTruthy()

		const [moyen] = await db.select().from(assets).where(eq(assets.id, mine!.assetId))
		expect(moyen?.temporary).toBe(true)
		expect(moyen?.organizationId).toBe(org.id)
		expect(moyen?.name).toBe('Router Test User')
	})

	// mono-Équipe : quand l'Organisation du lien n'a qu'UNE seule Équipe sur
	// l'Opération, le Moyen temporaire la rejoint d'office (amende le défaut « sans
	// Équipe » d'origine). Une Opération fraîche a déjà exactement 1 Équipe : celle que
	// `operation.create` sème pour l'Organisation propriétaire — c'est le cas mono-Équipe
	// nominal, sans créer d'Équipe supplémentaire.
	it('join attaches the temporary Moyen to the link Organization sole (seeded) Team', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Join Sole Team Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const seededTeamId = await soleTeamId(operation.id, org.id)
		const link = await createCaller(adminCtx).operationJoinLink.create({
			operationId: operation.id,
			role: 'ACTEUR',
			organizationId: org.id,
		})

		const { ctx: joinerCtx, userId: joinerId } = await signUpAndAuthenticate()
		await createCaller(joinerCtx).operationJoinLink.join({ id: link.id })

		const active = await createCaller(adminCtx).assignment.listActive({ operationId: operation.id })
		const mine = active.find((a) => a.userId === joinerId)
		if (!mine) throw new Error('joiner is not active on the map')
		const [moyen] = await db.select().from(assets).where(eq(assets.id, mine.assetId))
		expect(moyen?.temporary).toBe(true)
		expect(moyen?.teamId).toBe(seededTeamId)
	})

	// 0 Équipe ⇒ sans Équipe (défaut inchangé). On supprime l'Équipe semée
	// pour obtenir une Organisation du lien sans aucune Équipe sur l'Opération.
	it('join leaves the temporary Moyen without a Team when the link Organization has no Team', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Join No Team Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		// Drop the auto-seeded Team so the link Org has zero Teams on this Operation.
		await db
			.delete(teams)
			.where(and(eq(teams.operationId, operation.id), eq(teams.organizationId, org.id)))
		const link = await createCaller(adminCtx).operationJoinLink.create({
			operationId: operation.id,
			role: 'ACTEUR',
			organizationId: org.id,
		})

		const { ctx: joinerCtx, userId: joinerId } = await signUpAndAuthenticate()
		await createCaller(joinerCtx).operationJoinLink.join({ id: link.id })

		const active = await createCaller(adminCtx).assignment.listActive({ operationId: operation.id })
		const mine = active.find((a) => a.userId === joinerId)
		if (!mine) throw new Error('joiner is not active on the map')
		const [moyen] = await db.select().from(assets).where(eq(assets.id, mine.assetId))
		expect(moyen?.teamId).toBeNull()
	})

	// 2 Équipes ou plus ⇒ sans Équipe (défaut inchangé) : aucun rattachement
	// par défaut n'est défendable quand plusieurs candidats existent. L'Organisation
	// propriétaire a déjà l'Équipe semée ; en créer une seconde suffit à atteindre 2.
	it('join leaves the temporary Moyen without a Team when the link Organization has 2+ Teams', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Join Two Teams Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		// Seeded Team + this one = 2 candidate Teams for the link Org.
		await createCaller(adminCtx).team.create({
			name: 'Second Team',
			operationId: operation.id,
			organizationId: org.id,
		})
		const link = await createCaller(adminCtx).operationJoinLink.create({
			operationId: operation.id,
			role: 'ACTEUR',
			organizationId: org.id,
		})

		const { ctx: joinerCtx, userId: joinerId } = await signUpAndAuthenticate()
		await createCaller(joinerCtx).operationJoinLink.join({ id: link.id })

		const active = await createCaller(adminCtx).assignment.listActive({ operationId: operation.id })
		const mine = active.find((a) => a.userId === joinerId)
		if (!mine) throw new Error('joiner is not active on the map')
		const [moyen] = await db.select().from(assets).where(eq(assets.id, mine.assetId))
		expect(moyen?.teamId).toBeNull()
	})

	// Opération multi-organisations : le comptage est scopé à l'Organisation du
	// lien. La propriétaire n'a que son Équipe semée (donc exactement 1) ; une Équipe
	// appartenant à une AUTRE Organisation sur la même Opération n'est ni comptée (sinon
	// le total ≥2 basculerait à tort en « sans Équipe ») ni choisie comme destination.
	it('join counts Teams scoped to the link Organization only, not Operation-wide', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const linkOrg = await createOrganizationAs(adminCtx)
		const otherOrg = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Join Multi Org Op',
			owningOrganizationId: linkOrg.id,
			type: 'REAL',
		})
		// The link Organization has exactly one Team (the seeded default)...
		const linkOrgTeamId = await soleTeamId(operation.id, linkOrg.id)
		// ...while ANOTHER Organization also has a Team on this same Operation. Inserted
		// directly (that Org needn't participate for the FK) — the only thing under test
		// is that the scoped count ignores it.
		await db.insert(teams).values({
			id: generateId(),
			name: 'Other Org Team',
			operationId: operation.id,
			organizationId: otherOrg.id,
		})
		const link = await createCaller(adminCtx).operationJoinLink.create({
			operationId: operation.id,
			role: 'ACTEUR',
			organizationId: linkOrg.id,
		})

		const { ctx: joinerCtx, userId: joinerId } = await signUpAndAuthenticate()
		await createCaller(joinerCtx).operationJoinLink.join({ id: link.id })

		const active = await createCaller(adminCtx).assignment.listActive({ operationId: operation.id })
		const mine = active.find((a) => a.userId === joinerId)
		if (!mine) throw new Error('joiner is not active on the map')
		const [moyen] = await db.select().from(assets).where(eq(assets.id, mine.assetId))
		// Attached to the link Org's sole (seeded) Team, unconfused by the other Org's Team.
		expect(moyen?.teamId).toBe(linkOrgTeamId)
	})

	// An OBSERVER link carries no Organization (watch-only, no Asset owning Org):
	// joining through it makes the User a member but creates no Moyen — they observe,
	// they are not placed on the map.
	it('an OBSERVER join link creates no Moyen', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Observer No Moyen Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const link = await createCaller(adminCtx).operationJoinLink.create({
			operationId: operation.id,
			role: 'OBSERVER',
		})

		const { ctx: joinerCtx, userId: joinerId } = await signUpAndAuthenticate()
		await createCaller(joinerCtx).operationJoinLink.join({ id: link.id })

		const members = await createCaller(adminCtx).operationMember.list({ operationId: operation.id })
		expect(members.find((m) => m.userId === joinerId)?.role).toBe('OBSERVER')

		const active = await createCaller(adminCtx).assignment.listActive({ operationId: operation.id })
		expect(active.find((a) => a.userId === joinerId)).toBeUndefined()
	})

	it('caps role below ADMIN even for an Admin generator, enforced by the create input schema', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'No Admin Join Link Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		await expect(
			(createCaller(adminCtx).operationJoinLink.create as (input: unknown) => Promise<unknown>)({
				operationId: operation.id,
				role: 'ADMIN',
				organizationId: org.id,
			}),
		).rejects.toBeTruthy()
	})

	it('an Editor can only generate a link for their own Organization', async () => {
		const { ctx: ownerCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ownerCtx)
		const operation = await createCaller(ownerCtx).operation.create({
			name: 'Editor Join Link Scope Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const { ctx: editorCtx, userId: editorUserId } = await signUpAndAuthenticate()
		await db.insert(authMembers).values({
			id: crypto.randomUUID(),
			organizationId: org.betterAuthOrganizationId,
			userId: editorUserId,
			role: 'member',
			organizationRole: 'EDITOR',
			membershipStatus: 'ACTIVE',
			createdAt: new Date(),
		})
		await createCaller(editorCtx).operationMember.selfPromote({
			operationId: operation.id,
			organizationId: org.id,
			role: 'EDITOR',
		})

		const { ctx: otherOwnerCtx } = await signUpAndAuthenticate()
		const otherOrg = await createOrganizationAs(otherOwnerCtx)

		await expect(
			createCaller(editorCtx).operationJoinLink.create({
				operationId: operation.id,
				role: 'MEMBER',
				organizationId: otherOrg.id,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		const link = await createCaller(editorCtx).operationJoinLink.create({
			operationId: operation.id,
			role: 'MEMBER',
			organizationId: org.id,
		})
		expect(link.organizationId).toBe(org.id)
	})

	it('an Admin must choose an Organization participating in the Operation (BAD_REQUEST/FORBIDDEN otherwise)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Admin Participating Org Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const { ctx: otherOwnerCtx } = await signUpAndAuthenticate()
		const nonParticipatingOrg = await createOrganizationAs(otherOwnerCtx)

		await expect(
			createCaller(adminCtx).operationJoinLink.create({
				operationId: operation.id,
				role: 'MEMBER',
				organizationId: nonParticipatingOrg.id,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		// A genuinely participating Organization (inserted directly — no
		// operation.addOrganization procedure exists yet) is accepted.
		const participatingOrg = await createOrganizationAs(otherOwnerCtx)
		await db.insert(operationOrganizations).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			organizationId: participatingOrg.id,
		})
		const link = await createCaller(adminCtx).operationJoinLink.create({
			operationId: operation.id,
			role: 'MEMBER',
			organizationId: participatingOrg.id,
		})
		expect(link.organizationId).toBe(participatingOrg.id)
	})

	it('revoke stops the link from working, and emits OPERATION_JOIN_LINK_REVOKED', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Revoke Join Link Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const link = await createCaller(adminCtx).operationJoinLink.create({
			operationId: operation.id,
			role: 'OBSERVER',
		})

		await createCaller(adminCtx).operationJoinLink.revoke({ id: link.id })

		const { ctx: joinerCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(joinerCtx).operationJoinLink.join({ id: link.id }),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })

		const activeLinks = await createCaller(adminCtx).operationJoinLink.list({
			operationId: operation.id,
		})
		expect(activeLinks.map((l) => l.id)).not.toContain(link.id)

		const entries = await createCaller(adminCtx).logEntry.list({ operationId: operation.id })
		expect(entries).toContainEqual(
			expect.objectContaining({ code: 'OPERATION_JOIN_LINK_REVOKED', targetId: link.id }),
		)
	})

	it('rejects joining a link whose Operation is CLOSED', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Closed Operation Join Link Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const link = await createCaller(adminCtx).operationJoinLink.create({
			operationId: operation.id,
			role: 'OBSERVER',
		})
		await createCaller(adminCtx).operation.update({ id: operation.id, status: 'CLOSED' })

		// `get` surfaces the closure before any join attempt (ticket's "affiche
		// une erreur claire à l'ouverture" applies here as well as to a
		// manually revoked link) — the confirm screen checks this flag directly
		// rather than only finding out once `join` rejects.
		const details = await createCaller(anonymousCtx).operationJoinLink.get({ id: link.id })
		expect(details?.operationClosed).toBe(true)

		const { ctx: joinerCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(joinerCtx).operationJoinLink.join({ id: link.id }),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
	})

	it('attachToOrganization: true also grants Organization membership on join, and emits Journal entries for create/join', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Attach Org Join Link Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const link = await createCaller(adminCtx).operationJoinLink.create({
			operationId: operation.id,
			role: 'MEMBER',
			organizationId: org.id,
			attachToOrganization: true,
		})

		const { ctx: joinerCtx, userId: joinerId } = await signUpAndAuthenticate()
		await createCaller(joinerCtx).operationJoinLink.join({ id: link.id })

		const orgList = await createCaller(joinerCtx).organization.list()
		expect(orgList.map((o) => o.id)).toContain(org.id)

		// operationJoinLink.join's logSystemEvent call is fire-and-forget (same
		// tradeoff as poi.create) — its write can still be in flight once
		// join() resolves, so poll rather than assuming it has already landed.
		const entries = await waitFor(async () => {
			const rows = await createCaller(adminCtx).logEntry.list({ operationId: operation.id })
			return rows.some(
				(row) => row.code === 'OPERATION_JOIN_LINK_JOINED' && row.targetId === link.id,
			)
				? rows
				: undefined
		})
		expect(entries).toContainEqual(
			expect.objectContaining({ code: 'OPERATION_JOIN_LINK_CREATED', targetId: link.id }),
		)
		expect(entries).toContainEqual(
			expect.objectContaining({ code: 'OPERATION_JOIN_LINK_JOINED', targetId: link.id }),
		)
		expect(joinerId).toBeTruthy()
	})

	it('get returns operation/organization names for the confirm screen, or null once the id is unknown', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Get Join Link Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const link = await createCaller(adminCtx).operationJoinLink.create({
			operationId: operation.id,
			role: 'MEMBER',
			organizationId: org.id,
		})

		// The joining Organization's logo is surfaced by `get` for the App
		// Terrain join-link + account-creation screens. Set it here so the
		// non-null path is exercised as well as the field's presence.
		const logoUrl = 'https://cdn.example/org-logo.png'
		await db.update(organizations).set({ logoUrl }).where(eq(organizations.id, org.id))

		const details = await createCaller(anonymousCtx).operationJoinLink.get({ id: link.id })
		expect(details).toMatchObject({
			operationName: operation.name,
			organizationName: org.name,
			organizationLogoUrl: logoUrl,
			role: 'MEMBER',
			operationClosed: false,
		})

		const missing = await createCaller(anonymousCtx).operationJoinLink.get({
			id: crypto.randomUUID(),
		})
		expect(missing).toBeNull()
	})
})
