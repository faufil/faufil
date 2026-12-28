import {
	and,
	count,
	db,
	eq,
	messages,
	operationMembers,
	operationOrganizations,
	pool,
} from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'
import { setUpMessagingFixture } from '../testing/messaging-fixture'
import {
	createCaller,
	createOrganizationAs,
	defaultAssetTypeId,
	nextEventOfType,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

describe('message router (unified Message: threads, audience, write table)', () => {
	describe('message.send — write table', () => {
		it('an Admin writes into any fil of the Opération', async () => {
			const { adminCtx, operation, org, team, asset } = await setUpMessagingFixture()

			const operationMessage = await createCaller(adminCtx).message.send({
				operationId: operation.id,
				targetType: 'operation',
				text: 'Tous',
			})
			expect(operationMessage.targetType).toBe('operation')

			const organizationMessage = await createCaller(adminCtx).message.send({
				operationId: operation.id,
				targetType: 'organization',
				targetOrganizationId: org.id,
				text: 'Organisation',
			})
			expect(organizationMessage.targetOrganizationId).toBe(org.id)

			const teamMessage = await createCaller(adminCtx).message.send({
				operationId: operation.id,
				targetType: 'team',
				targetTeamId: team.id,
				text: 'Équipe',
			})
			expect(teamMessage.targetTeamId).toBe(team.id)

			const assetMessage = await createCaller(adminCtx).message.send({
				operationId: operation.id,
				targetType: 'asset',
				targetAssetId: asset.id,
				text: 'Moyen',
			})
			expect(assetMessage.targetAssetId).toBe(asset.id)
		})

		it("an Éditeur writes into their own Organization's organization/team/asset fils, never 'operation' (FORBIDDEN)", async () => {
			const { editorCtx, operation, org, team, asset } = await setUpMessagingFixture()

			await expect(
				createCaller(editorCtx).message.send({
					operationId: operation.id,
					targetType: 'operation',
					text: 'Should not send',
				}),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })

			const organizationMessage = await createCaller(editorCtx).message.send({
				operationId: operation.id,
				targetType: 'organization',
				targetOrganizationId: org.id,
				text: 'Organisation',
			})
			expect(organizationMessage.authorOrganizationId).toBe(org.id)

			const teamMessage = await createCaller(editorCtx).message.send({
				operationId: operation.id,
				targetType: 'team',
				targetTeamId: team.id,
				text: 'Équipe',
			})
			expect(teamMessage.targetTeamId).toBe(team.id)

			const assetMessage = await createCaller(editorCtx).message.send({
				operationId: operation.id,
				targetType: 'asset',
				targetAssetId: asset.id,
				text: 'Moyen',
			})
			expect(assetMessage.targetAssetId).toBe(asset.id)
		})

		it("rejects an Éditeur writing into a different Organization's fils (FORBIDDEN)", async () => {
			const { editorCtx, operation, adminCtx } = await setUpMessagingFixture()
			const otherOrg = await createOrganizationAs(adminCtx)
			await db.insert(operationOrganizations).values({
				id: crypto.randomUUID(),
				operationId: operation.id,
				organizationId: otherOrg.id,
			})

			await expect(
				createCaller(editorCtx).message.send({
					operationId: operation.id,
					targetType: 'organization',
					targetOrganizationId: otherOrg.id,
					text: 'Should not send',
				}),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })
		})

		it("a Membre/Acteur with an active Assignment writes into their own Moyen, their own Équipe, and 'Tous' — never an Organization fil", async () => {
			const { memberCtx, operation, org, team, asset } = await setUpMessagingFixture()

			const assetMessage = await createCaller(memberCtx).message.send({
				operationId: operation.id,
				targetType: 'asset',
				targetAssetId: asset.id,
				text: 'ETA 5 min',
			})
			expect(assetMessage.targetAssetId).toBe(asset.id)

			const teamMessage = await createCaller(memberCtx).message.send({
				operationId: operation.id,
				targetType: 'team',
				targetTeamId: team.id,
				text: 'Repli sur le poste',
			})
			expect(teamMessage.targetTeamId).toBe(team.id)

			const operationMessage = await createCaller(memberCtx).message.send({
				operationId: operation.id,
				targetType: 'operation',
				text: 'Bien reçu',
			})
			expect(operationMessage.targetType).toBe('operation')

			await expect(
				createCaller(memberCtx).message.send({
					operationId: operation.id,
					targetType: 'organization',
					targetOrganizationId: org.id,
					text: 'Should not send',
				}),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })
		})

		it("rejects a Membre/Acteur with an active Assignment writing into a sibling Équipe's fil (FORBIDDEN)", async () => {
			const { adminCtx, memberCtx, operation, org } = await setUpMessagingFixture()
			const otherTeam = await createCaller(adminCtx).team.create({
				name: 'Bravo',
				operationId: operation.id,
				organizationId: org.id,
			})

			await expect(
				createCaller(memberCtx).message.send({
					operationId: operation.id,
					targetType: 'team',
					targetTeamId: otherTeam.id,
					text: 'Should not send',
				}),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })
		})

		it('rejects a Membre/Acteur with an active Assignment writing into a sibling Moyen fil (FORBIDDEN)', async () => {
			const { adminCtx, memberCtx, operation, org, team } = await setUpMessagingFixture()
			const statuses = await createCaller(adminCtx).assetStatus.list({ operationId: operation.id })
			const activeStatus = statuses.find((s) => s.code === 'active')
			if (!activeStatus) throw new Error('active status not seeded')
			const otherAsset = await createCaller(adminCtx).asset.create({
				name: 'Second Asset',
				assetTypeId: await defaultAssetTypeId(adminCtx, operation.id),
				organizationId: org.id,
				operationId: operation.id,
				teamId: team.id,
				statusId: activeStatus.id,
			})

			await expect(
				createCaller(memberCtx).message.send({
					operationId: operation.id,
					targetType: 'asset',
					targetAssetId: otherAsset.id,
					text: 'Should not send',
				}),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })
		})

		it('rejects a Membre with no active Assignment writing anywhere (FORBIDDEN)', async () => {
			const { operation, org } = await setUpMessagingFixture()
			const { userId: unassignedUserId, ctx: unassignedCtx } = await signUpAndAuthenticate()
			await db.insert(operationMembers).values({
				id: crypto.randomUUID(),
				operationId: operation.id,
				userId: unassignedUserId,
				organizationId: org.id,
				role: 'MEMBER',
			})

			await expect(
				createCaller(unassignedCtx).message.send({
					operationId: operation.id,
					targetType: 'operation',
					text: 'Should not send',
				}),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })
		})

		it('rejects an Observateur writing anywhere (FORBIDDEN)', async () => {
			const { operation } = await setUpMessagingFixture()
			const { userId: observerUserId, ctx: observerCtx } = await signUpAndAuthenticate()
			await db.insert(operationMembers).values({
				id: crypto.randomUUID(),
				operationId: operation.id,
				userId: observerUserId,
				organizationId: null,
				role: 'OBSERVER',
			})

			await expect(
				createCaller(observerCtx).message.send({
					operationId: operation.id,
					targetType: 'operation',
					text: 'Should not send',
				}),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })
		})

		// An ACTEUR has full Membre parity: same three channels.
		it('an Acteur with an active Assignment gets the same three channels as a Membre', async () => {
			const { adminCtx, operation, org, team, asset } = await setUpMessagingFixture()
			const { userId: acteurUserId, ctx: acteurCtx } = await signUpAndAuthenticate()
			await db.insert(operationMembers).values({
				id: crypto.randomUUID(),
				operationId: operation.id,
				userId: acteurUserId,
				organizationId: org.id,
				role: 'ACTEUR',
			})
			await createCaller(adminCtx).assignment.assign({
				operationId: operation.id,
				userId: acteurUserId,
				assetId: asset.id,
			})

			const assetMessage = await createCaller(acteurCtx).message.send({
				operationId: operation.id,
				targetType: 'asset',
				targetAssetId: asset.id,
				text: 'Acteur au rapport',
			})
			expect(assetMessage.text).toBe('Acteur au rapport')

			const teamMessage = await createCaller(acteurCtx).message.send({
				operationId: operation.id,
				targetType: 'team',
				targetTeamId: team.id,
				text: 'Repli sur le poste',
			})
			expect(teamMessage.targetTeamId).toBe(team.id)

			await expect(
				createCaller(acteurCtx).message.send({
					operationId: operation.id,
					targetType: 'organization',
					targetOrganizationId: org.id,
					text: 'Should not send',
				}),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })
		})

		it('rejects field replies when fieldRepliesEnabled is off (BAD_REQUEST), PC writes unaffected', async () => {
			const { adminCtx, memberCtx, operation, asset } = await setUpMessagingFixture()
			await createCaller(adminCtx).operation.update({
				id: operation.id,
				fieldRepliesEnabled: false,
			})

			await expect(
				createCaller(memberCtx).message.send({
					operationId: operation.id,
					targetType: 'asset',
					targetAssetId: asset.id,
					text: 'Should not send',
				}),
			).rejects.toMatchObject({ code: 'BAD_REQUEST' })

			const pcMessage = await createCaller(adminCtx).message.send({
				operationId: operation.id,
				targetType: 'operation',
				text: 'Still works',
			})
			expect(pcMessage.text).toBe('Still works')
		})
	})

	// The position a field message carries, and the Pause rule that
	// strips it regardless of the entry door.
	describe('message.send — position', () => {
		it('carries the position and its own capturedAt, verbatim — not resolved server-side', async () => {
			const { memberCtx, operation, asset } = await setUpMessagingFixture()

			// The heart of the ticket: a message written offline at 10:04 and only
			// reaching the server at 14:12 (the outbox can hold it for
			// hours) must keep the 10:04 position — never one resolved at insert
			// time, which would silently relocate it to wherever the sender is by
			// the time coverage returns.
			const writtenAt = new Date(Date.now() - 4 * 60 * 60 * 1000 - 8 * 60 * 1000)
			const message = await createCaller(memberCtx).message.send({
				operationId: operation.id,
				targetType: 'asset',
				targetAssetId: asset.id,
				text: 'Je suis arrivé au point de RV',
				lat: 44.1,
				lon: 5.2,
				capturedAt: writtenAt,
			})

			expect(message.lat).toBeCloseTo(44.1)
			expect(message.lon).toBeCloseTo(5.2)
			expect(message.capturedAt).toEqual(writtenAt)
			// Not the same instant as `createdAt` — that's the entire point of
			// carrying a distinct capturedAt rather than reusing the insert time.
			expect(message.capturedAt?.getTime()).not.toBeCloseTo(message.createdAt.getTime(), -3)
		})

		it('a PC message never carries a position, even absent from the input', async () => {
			const { adminCtx, operation } = await setUpMessagingFixture()

			const message = await createCaller(adminCtx).message.send({
				operationId: operation.id,
				targetType: 'operation',
				text: 'Renforts envoyés au nord',
			})

			expect(message.lat).toBeNull()
			expect(message.lon).toBeNull()
			expect(message.capturedAt).toBeNull()
		})

		it('a message written by a Moyen in Pause is sent without position (domain rule, not just an ingestion guard)', async () => {
			const { memberCtx, operation, asset } = await setUpMessagingFixture()
			const statuses = await createCaller(memberCtx).assetStatus.list({ operationId: operation.id })
			const unavailable = statuses.find((s) => s.code === 'unavailable')
			if (!unavailable) throw new Error('unavailable status not seeded')
			await createCaller(memberCtx).asset.setMyStatus({
				operationId: operation.id,
				statusId: unavailable.id,
			})

			// The client can be a step behind the Pause itself and still
			// attach a position — the server must strip it regardless of any client-side
			// check. The message itself still goes
			// through: Pause silences the position, never the text.
			const message = await createCaller(memberCtx).message.send({
				operationId: operation.id,
				targetType: 'asset',
				targetAssetId: asset.id,
				text: 'Je reviens dans dix minutes',
				lat: 44.1,
				lon: 5.2,
				capturedAt: new Date(),
			})

			expect(message.text).toBe('Je reviens dans dix minutes')
			expect(message.lat).toBeNull()
			expect(message.lon).toBeNull()
			expect(message.capturedAt).toBeNull()

			const [row] = await db.select().from(messages).where(eq(messages.id, message.id))
			expect(row?.lat).toBeNull()
			expect(row?.lon).toBeNull()
			expect(row?.capturedAt).toBeNull()
		})
	})

	// The discriminant `useMessageNotifications` (App Terrain) and the
	// reply composer's own audience-inheritance both key off, made visible on every row a
	// client reads — `send`'s own return, and `list`'s historical rows alike.
	describe('message — isDescending', () => {
		it('is true for a PC (Admin/Éditeur) message, false for a field (Membre/Acteur) one', async () => {
			const { adminCtx, editorCtx, memberCtx, operation, org, asset } =
				await setUpMessagingFixture()
			const adminMessage = await createCaller(adminCtx).message.send({
				operationId: operation.id,
				targetType: 'operation',
				text: 'Consigne',
			})
			const editorMessage = await createCaller(editorCtx).message.send({
				operationId: operation.id,
				targetType: 'organization',
				targetOrganizationId: org.id,
				text: 'Consigne Organisation',
			})
			const memberMessage = await createCaller(memberCtx).message.send({
				operationId: operation.id,
				targetType: 'asset',
				targetAssetId: asset.id,
				text: 'ETA 5 min',
			})

			expect(adminMessage.isDescending).toBe(true)
			expect(editorMessage.isDescending).toBe(true)
			expect(memberMessage.isDescending).toBe(false)
		})

		it('is carried by message.list for a historical row too, not just the row `send` just returned', async () => {
			const { adminCtx, memberCtx, operation, asset } = await setUpMessagingFixture()
			await createCaller(adminCtx).message.send({
				operationId: operation.id,
				targetType: 'asset',
				targetAssetId: asset.id,
				text: 'Direction nord',
			})
			await createCaller(memberCtx).message.send({
				operationId: operation.id,
				targetType: 'asset',
				targetAssetId: asset.id,
				text: 'Bien reçu',
			})

			const listed = await createCaller(memberCtx).message.list({
				operationId: operation.id,
				kind: 'mine',
			})
			expect(listed.find((m) => m.text === 'Direction nord')?.isDescending).toBe(true)
			expect(listed.find((m) => m.text === 'Bien reçu')?.isDescending).toBe(false)
		})
	})

	// The map bubble names the Moyen a positioned message was written
	// from. Not a snapshot column: resolved live against Assignment history at the message's
	// own `createdAt`, the exact `startedAt ≤ T AND (endedAt IS NULL OR endedAt > T)` predicate
	// `replay.stateAt` already uses for "état à T" — same precedent as `isDescending` staying
	// live rather than stored.
	describe('message — authorAssetId', () => {
		it("carries the author's Asset at send time", async () => {
			const { memberCtx, operation, asset } = await setUpMessagingFixture()

			const message = await createCaller(memberCtx).message.send({
				operationId: operation.id,
				targetType: 'asset',
				targetAssetId: asset.id,
				text: 'ETA 5 min',
			})

			expect(message.authorAssetId).toBe(asset.id)
		})

		it('is null for a PC message — an Admin/Éditeur has no Moyen of their own', async () => {
			const { adminCtx, operation } = await setUpMessagingFixture()

			const message = await createCaller(adminCtx).message.send({
				operationId: operation.id,
				targetType: 'operation',
				text: 'Renforts envoyés au nord',
			})

			expect(message.authorAssetId).toBeNull()
		})

		it('stays pinned to the Asset held at send time, even after the author is reassigned', async () => {
			const { adminCtx, memberCtx, memberUserId, operation, org, asset } =
				await setUpMessagingFixture()

			const firstMessage = await createCaller(memberCtx).message.send({
				operationId: operation.id,
				targetType: 'asset',
				targetAssetId: asset.id,
				text: 'ETA 5 min',
			})

			const secondAsset = await createCaller(adminCtx).asset.create({
				name: 'Ambulance 2',
				assetTypeId: await defaultAssetTypeId(adminCtx, operation.id),
				organizationId: org.id,
				operationId: operation.id,
				statusId: asset.statusId,
			})
			await createCaller(adminCtx).assignment.assign({
				operationId: operation.id,
				userId: memberUserId,
				assetId: secondAsset.id,
			})

			const secondMessage = await createCaller(memberCtx).message.send({
				operationId: operation.id,
				targetType: 'asset',
				targetAssetId: secondAsset.id,
				text: 'Bien arrivé',
			})

			// Re-fetching the first message's fil must still resolve its author's
			// *historical* Asset, not the reassignment that happened since — a plain
			// "current assignment" lookup at read time would get this wrong. Read as
			// the Admin (not the reassigned Membre, who can no longer
			// read their old Moyen's own fil at all once reassigned — an orthogonal
			// rule to the one this test verifies).
			const listed = await createCaller(adminCtx).message.list({
				operationId: operation.id,
				kind: 'mine',
			})
			expect(listed.find((m) => m.id === firstMessage.id)?.authorAssetId).toBe(asset.id)
			expect(listed.find((m) => m.id === secondMessage.id)?.authorAssetId).toBe(secondAsset.id)
		})
	})

	// The field outbox resends a message whose outcome an app kill left
	// unknown; a client-fixed id must make that resend a no-op, not a second message — same
	// guarantee, same shape as poi.create's own.
	describe('client-supplied id makes a resend idempotent', () => {
		it('returns the same message instead of sending a second one', async () => {
			const { adminCtx, operation, asset } = await setUpMessagingFixture()
			const input = {
				id: crypto.randomUUID(),
				operationId: operation.id,
				targetType: 'asset' as const,
				targetAssetId: asset.id,
				text: 'Point hors réseau',
			}

			const first = await createCaller(adminCtx).message.send(input)
			const resent = await createCaller(adminCtx).message.send(input)

			expect(resent.id).toBe(first.id)
			const listed = await createCaller(adminCtx).message.list({
				operationId: operation.id,
				kind: 'target',
				targetType: 'asset',
				targetAssetId: asset.id,
			})
			expect(listed.filter((message) => message.id === first.id)).toHaveLength(1)
		})

		it('refuses an id that belongs to another Operation’s Message', async () => {
			const { adminCtx, operation, asset } = await setUpMessagingFixture()
			const {
				adminCtx: otherAdminCtx,
				operation: otherOperation,
				asset: otherAsset,
			} = await setUpMessagingFixture()
			const id = crypto.randomUUID()
			await createCaller(adminCtx).message.send({
				id,
				operationId: operation.id,
				targetType: 'asset',
				targetAssetId: asset.id,
				text: 'Chez A',
			})

			await expect(
				createCaller(otherAdminCtx).message.send({
					id,
					operationId: otherOperation.id,
					targetType: 'asset',
					targetAssetId: otherAsset.id,
					text: 'Tentative depuis B',
				}),
			).rejects.toMatchObject({ code: 'CONFLICT' })
		})
	})

	// "Répondre" is a plain context quote: it never changes the
	// reply's own target, which always comes from the open channel. This
	// replaces the old citation-inherited audience wholesale — there is
	// no longer a widening path through a reply at all.
	describe('message.send — replies', () => {
		it('replying to a readable message quotes it without changing the reply’s own target audience', async () => {
			const { adminCtx, memberCtx, operation, asset } = await setUpMessagingFixture()
			const original = await createCaller(adminCtx).message.send({
				operationId: operation.id,
				targetType: 'operation',
				text: 'Rentrez au dépôt',
			})

			const reply = await createCaller(memberCtx).message.send({
				operationId: operation.id,
				targetType: 'asset',
				targetAssetId: asset.id,
				text: 'Bien reçu',
				replyToMessageId: original.id,
			})
			expect(reply.replyToMessageId).toBe(original.id)
			expect(reply.targetAssetId).toBe(asset.id)
		})

		it('rejects quoting a message outside the caller’s own audience (FORBIDDEN)', async () => {
			const { adminCtx, memberCtx, operation, org, team, asset } = await setUpMessagingFixture()
			const otherTeam = await createCaller(adminCtx).team.create({
				name: 'Bravo',
				operationId: operation.id,
				organizationId: org.id,
			})
			expect(otherTeam.id).not.toBe(team.id)
			const unreadable = await createCaller(adminCtx).message.send({
				operationId: operation.id,
				targetType: 'team',
				targetTeamId: otherTeam.id,
				text: 'Bravo only',
			})

			await expect(
				createCaller(memberCtx).message.send({
					operationId: operation.id,
					targetType: 'asset',
					targetAssetId: asset.id,
					text: 'Should not send',
					replyToMessageId: unreadable.id,
				}),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })
		})

		it('a Membre replying to a PC "Tous" message from the "Tous" channel keeps the operation target — because that channel is always open to them, not because of the reply', async () => {
			const { adminCtx, memberCtx, operation } = await setUpMessagingFixture()
			const original = await createCaller(adminCtx).message.send({
				operationId: operation.id,
				targetType: 'operation',
				text: 'Rentrez au dépôt',
			})

			const reply = await createCaller(memberCtx).message.send({
				operationId: operation.id,
				targetType: 'operation',
				text: 'Bien reçu',
				replyToMessageId: original.id,
			})
			expect(reply.targetType).toBe('operation')
			expect(reply.isDescending).toBe(false)
		})

		it('quoting a "Tous" message while writing from the "Mon équipe" channel sends to the team, not the quoted target (no more inheritance)', async () => {
			const { adminCtx, memberCtx, operation, team } = await setUpMessagingFixture()
			const toAll = await createCaller(adminCtx).message.send({
				operationId: operation.id,
				targetType: 'operation',
				text: 'Rentrez au dépôt',
			})

			// Under the old reply rule this would have been FORBIDDEN (a citation only
			// licensed its own exact target). "team" is now a directly
			// writable channel regardless of what's quoted, so this now succeeds.
			const reply = await createCaller(memberCtx).message.send({
				operationId: operation.id,
				targetType: 'team',
				targetTeamId: team.id,
				text: 'Repli sur le poste',
				replyToMessageId: toAll.id,
			})
			expect(reply.targetTeamId).toBe(team.id)
		})

		it("a Membre replying to a fellow crew member's message from a channel that member also wrote to succeeds — the writer is never gated by who authored the quote", async () => {
			const { adminCtx, memberCtx, operation, org, team, asset } = await setUpMessagingFixture()
			const statuses = await createCaller(adminCtx).assetStatus.list({ operationId: operation.id })
			const activeStatus = statuses.find((s) => s.code === 'active')
			if (!activeStatus) throw new Error('active status not seeded')
			const secondAsset = await createCaller(adminCtx).asset.create({
				name: 'Ambulance 2',
				assetTypeId: await defaultAssetTypeId(adminCtx, operation.id),
				organizationId: org.id,
				operationId: operation.id,
				teamId: team.id,
				statusId: activeStatus.id,
			})
			const { userId: member2UserId, ctx: member2Ctx } = await signUpAndAuthenticate()
			await db.insert(operationMembers).values({
				id: crypto.randomUUID(),
				operationId: operation.id,
				userId: member2UserId,
				organizationId: org.id,
				role: 'MEMBER',
			})
			await createCaller(adminCtx).assignment.assign({
				operationId: operation.id,
				userId: member2UserId,
				assetId: secondAsset.id,
			})

			const memberMessage = await createCaller(memberCtx).message.send({
				operationId: operation.id,
				targetType: 'team',
				targetTeamId: team.id,
				text: 'Bien reçu',
			})

			// Under the old reply rule this would have been FORBIDDEN (replying to a
			// fellow crew member's message never widened). "team" is now
			// a directly writable channel for any crew of that team — the second
			// Membre needs no citation at all, PC-authored or otherwise.
			const secondReply = await createCaller(member2Ctx).message.send({
				operationId: operation.id,
				targetType: 'team',
				targetTeamId: team.id,
				text: 'Reçu aussi',
				replyToMessageId: memberMessage.id,
			})
			expect(secondReply.targetTeamId).toBe(team.id)
		})

		it('fieldRepliesEnabled off cuts every field channel, quoted or not', async () => {
			const { adminCtx, memberCtx, operation } = await setUpMessagingFixture()
			const original = await createCaller(adminCtx).message.send({
				operationId: operation.id,
				targetType: 'operation',
				text: 'Rentrez au dépôt',
			})
			await createCaller(adminCtx).operation.update({
				id: operation.id,
				fieldRepliesEnabled: false,
			})

			await expect(
				createCaller(memberCtx).message.send({
					operationId: operation.id,
					targetType: 'operation',
					text: 'Should not send',
					replyToMessageId: original.id,
				}),
			).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		})
	})

	describe('message.threads', () => {
		it('the organization fil only appears in a multi-Organization Opération', async () => {
			const { adminCtx, operation, org } = await setUpMessagingFixture()

			const monoOrg = await createCaller(adminCtx).message.threads({ operationId: operation.id })
			expect(monoOrg.some((thread) => thread.targetType === 'organization')).toBe(false)

			const otherOrg = await createOrganizationAs(adminCtx)
			await db.insert(operationOrganizations).values({
				id: crypto.randomUUID(),
				operationId: operation.id,
				organizationId: otherOrg.id,
			})

			const multiOrg = await createCaller(adminCtx).message.threads({ operationId: operation.id })
			const organizationThreads = multiOrg.filter((thread) => thread.targetType === 'organization')
			expect(organizationThreads.map((thread) => thread.targetOrganizationId).sort()).toEqual(
				[org.id, otherOrg.id].sort(),
			)
		})

		it("lists a Membre's own Moyen fil with its last message", async () => {
			const { adminCtx, memberCtx, operation, asset } = await setUpMessagingFixture()
			await createCaller(adminCtx).message.send({
				operationId: operation.id,
				targetType: 'asset',
				targetAssetId: asset.id,
				text: 'Direction nord',
			})

			const threads = await createCaller(memberCtx).message.threads({ operationId: operation.id })
			const assetThread = threads.find(
				(thread) => thread.targetType === 'asset' && thread.targetAssetId === asset.id,
			)
			expect(assetThread?.lastMessage?.text).toBe('Direction nord')
			// The field counts a PC message as unread (no unreadScope = field).
			expect(assetThread?.unreadCount).toBe(1)
		})

		// Unread = messages written FROM THE FIELD that the caller has not
		// read; a message written from the PC (by anyone) never counts.
		it('counts only ascending messages as unread, per reader, and markThreadRead is per caller', async () => {
			const { adminCtx, editorCtx, memberCtx, operation, asset } = await setUpMessagingFixture()
			const assetFil = {
				operationId: operation.id,
				targetType: 'asset' as const,
				targetAssetId: asset.id,
			}
			const unreadOf = async (ctx: typeof adminCtx) => {
				const threads = await createCaller(ctx).message.threads({
					operationId: operation.id,
					unreadScope: 'ascending',
				})
				return threads.find((t) => t.targetType === 'asset' && t.targetAssetId === asset.id)
					?.unreadCount
			}

			await createCaller(memberCtx).message.send({ ...assetFil, text: 'Bien reçu' })
			await createCaller(memberCtx).message.send({ ...assetFil, text: 'En position' })
			await createCaller(editorCtx).message.send({ ...assetFil, text: 'Direction nord' })

			expect(await unreadOf(adminCtx)).toBe(2)
			expect(await unreadOf(editorCtx)).toBe(2)

			await createCaller(adminCtx).message.markThreadRead(assetFil)
			expect(await unreadOf(adminCtx)).toBe(0)
			expect(await unreadOf(editorCtx)).toBe(2)
		})

		// The App Terrain counts every readable message not written by the
		// caller, whoever wrote it, and an Éditeur in the field counts the same way.
		it('counts PC messages as unread for the field, never the own ones', async () => {
			const { adminCtx, editorCtx, memberCtx, operation, asset } = await setUpMessagingFixture()
			const assetFil = {
				operationId: operation.id,
				targetType: 'asset' as const,
				targetAssetId: asset.id,
			}
			const unreadOf = async (ctx: typeof adminCtx) => {
				const threads = await createCaller(ctx).message.threads({ operationId: operation.id })
				return threads.find((t) => t.targetType === 'asset' && t.targetAssetId === asset.id)
					?.unreadCount
			}

			await createCaller(adminCtx).message.send({ ...assetFil, text: 'Direction nord' })
			expect(await unreadOf(memberCtx)).toBe(1)
			expect(await unreadOf(editorCtx)).toBe(1)
			expect(await unreadOf(adminCtx)).toBe(0)

			const [message] = (await createCaller(memberCtx).message.list({
				...assetFil,
				kind: 'target',
			})) as Array<{ id: string }>
			await createCaller(memberCtx).message.markRead({ messageId: message.id })
			expect(await unreadOf(memberCtx)).toBe(0)
			expect(await unreadOf(editorCtx)).toBe(1)
		})

		it('markThreadRead refuses a caller who cannot read the fil', async () => {
			const { operation, team } = await setUpMessagingFixture()
			const { ctx: outsiderCtx } = await signUpAndAuthenticate()
			await expect(
				createCaller(outsiderCtx).message.markThreadRead({
					operationId: operation.id,
					targetType: 'team',
					targetTeamId: team.id,
				}),
			).rejects.toThrow()
		})

		it("does not offer a sibling Team's fil to a field Membre", async () => {
			const { adminCtx, memberCtx, operation, org, team } = await setUpMessagingFixture()
			const otherTeam = await createCaller(adminCtx).team.create({
				name: 'Bravo',
				operationId: operation.id,
				organizationId: org.id,
			})
			expect(otherTeam.id).not.toBe(team.id)

			const threads = await createCaller(memberCtx).message.threads({ operationId: operation.id })
			expect(threads.some((thread) => thread.targetTeamId === otherTeam.id)).toBe(false)
			expect(threads.some((thread) => thread.targetTeamId === team.id)).toBe(true)
		})
	})

	describe('message.list', () => {
		it("kind: 'target' returns one fil's history in order, and rejects a fil outside the caller's audience", async () => {
			const { adminCtx, memberCtx, operation, org, team, asset } = await setUpMessagingFixture()
			await createCaller(adminCtx).message.send({
				operationId: operation.id,
				targetType: 'asset',
				targetAssetId: asset.id,
				text: 'Premier',
			})
			await createCaller(memberCtx).message.send({
				operationId: operation.id,
				targetType: 'asset',
				targetAssetId: asset.id,
				text: 'Second',
			})

			const history = await createCaller(memberCtx).message.list({
				operationId: operation.id,
				kind: 'target',
				targetType: 'asset',
				targetAssetId: asset.id,
			})
			expect(history.map((message) => message.text)).toEqual(['Premier', 'Second'])

			const otherTeam = await createCaller(adminCtx).team.create({
				name: 'Bravo',
				operationId: operation.id,
				organizationId: org.id,
			})
			expect(otherTeam.id).not.toBe(team.id)
			await expect(
				createCaller(memberCtx).message.list({
					operationId: operation.id,
					kind: 'target',
					targetType: 'team',
					targetTeamId: otherTeam.id,
				}),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })
		})

		it("kind: 'mine' merges every fil currently addressed to the caller (App Terrain's fused stream)", async () => {
			const { adminCtx, memberCtx, operation, org, team, asset } = await setUpMessagingFixture()
			await createCaller(adminCtx).message.send({
				operationId: operation.id,
				targetType: 'operation',
				text: 'Tous',
			})
			await createCaller(adminCtx).message.send({
				operationId: operation.id,
				targetType: 'asset',
				targetAssetId: asset.id,
				text: 'Moyen',
			})
			const otherTeam = await createCaller(adminCtx).team.create({
				name: 'Bravo',
				operationId: operation.id,
				organizationId: org.id,
			})
			expect(otherTeam.id).not.toBe(team.id)
			await createCaller(adminCtx).message.send({
				operationId: operation.id,
				targetType: 'team',
				targetTeamId: otherTeam.id,
				text: 'Bravo only',
			})

			const mine = await createCaller(memberCtx).message.list({
				operationId: operation.id,
				kind: 'mine',
			})
			expect(mine.map((message) => message.text).sort()).toEqual(['Moyen', 'Tous'])
		})

		// A fil that outgrows the page size used to be stuck forever on its
		// oldest page (no cursor, `ORDER BY createdAt ASC LIMIT 200`): a reload never
		// surfaced anything sent after the 200th message. Shared by both branches
		// below, each seeding directly (not via `send`) to control `createdAt`
		// precisely across a set large enough to force a second page, and asserting
		// the first page is the most recent 200 in chronological order, with the
		// rest reachable one cursor-page at a time.
		async function seedMessagesAndAssertPagination(params: {
			operationId: string
			authorId: string
			authorOrganizationId: string
			targetType: 'operation' | 'asset'
			targetAssetId?: string
			listPage: (cursor?: { createdAt: string; id: string }) => Promise<
				{ text: string; createdAt: Date; id: string }[]
			>
		}) {
			const { operationId, authorId, authorOrganizationId, targetType, targetAssetId, listPage } =
				params
			const now = Date.now()
			const SECOND = 1000
			const TOTAL = 220
			// Message `i`'s createdAt is `now - (TOTAL - i) * SECOND`, so message
			// `TOTAL - 1` is the most recently sent one.
			await db.insert(messages).values(
				Array.from({ length: TOTAL }, (_, i) => ({
					id: crypto.randomUUID(),
					operationId,
					targetType,
					...(targetAssetId ? { targetAssetId } : {}),
					authorId,
					authorOrganizationId,
					text: `Message ${i}`,
					createdAt: new Date(now - (TOTAL - i) * SECOND),
				})),
			)

			const firstPage = await listPage()
			expect(firstPage).toHaveLength(200)
			expect(firstPage.at(-1)?.text).toBe(`Message ${TOTAL - 1}`)
			expect(firstPage[0]?.text).toBe(`Message ${TOTAL - 200}`)

			const oldest = firstPage[0]
			if (!oldest) throw new Error('expected a first page')
			const olderPage = await listPage({ createdAt: oldest.createdAt.toISOString(), id: oldest.id })
			expect(olderPage.map((message) => message.text)).toEqual(
				Array.from({ length: TOTAL - 200 }, (_, i) => `Message ${i}`),
			)
		}

		it('kind: "target" serves the most recent page first, and an older page is reachable by cursor', async () => {
			const { adminUserId, adminCtx, org, operation, asset } = await setUpMessagingFixture()
			await seedMessagesAndAssertPagination({
				operationId: operation.id,
				authorId: adminUserId,
				authorOrganizationId: org.id,
				targetType: 'asset',
				targetAssetId: asset.id,
				listPage: (cursor) =>
					createCaller(adminCtx).message.list({
						operationId: operation.id,
						kind: 'target',
						targetType: 'asset',
						targetAssetId: asset.id,
						cursor,
					}),
			})
		})

		// The `'mine'` branch had the exact same ordering bug (`message.ts:550-551`
		// pre-fix) — its own fetch, independent of `'target'`'s, needs the same
		// coverage. Targets `operation` ("Tous") so `canReadMessage`'s post-fetch
		// filter (kept as-is by this diff) never drops a row here.
		it('kind: "mine" serves the most recent page first too, and paginates the same way', async () => {
			const { adminUserId, adminCtx, org, operation } = await setUpMessagingFixture()
			await seedMessagesAndAssertPagination({
				operationId: operation.id,
				authorId: adminUserId,
				authorOrganizationId: org.id,
				targetType: 'operation',
				listPage: (cursor) =>
					createCaller(adminCtx).message.list({ operationId: operation.id, kind: 'mine', cursor }),
			})
		})
	})

	describe('message.recipients (aggregated by Moyen)', () => {
		it('a Moyen reads as soon as one crew member has read it, detail by person still available', async () => {
			const { adminCtx, memberCtx, memberUserId, operation, asset } = await setUpMessagingFixture()
			const sent = await createCaller(adminCtx).message.send({
				operationId: operation.id,
				targetType: 'asset',
				targetAssetId: asset.id,
				text: 'Lu ?',
			})

			const beforeRead = await createCaller(adminCtx).message.recipients({ messageId: sent.id })
			const recipient = beforeRead.find((row) => row.assetId === asset.id)
			expect(recipient?.read).toBe(false)

			await createCaller(memberCtx).message.markRead({ messageId: sent.id })
			const afterRead = await createCaller(adminCtx).message.recipients({ messageId: sent.id })
			const recipientAfter = afterRead.find((row) => row.assetId === asset.id)
			expect(recipientAfter?.read).toBe(true)
			expect(recipientAfter?.readers.map((reader) => reader.userId)).toContain(memberUserId)
		})

		it('markRead is idempotent — a repeat call keeps the first readAt', async () => {
			const { adminCtx, memberCtx, operation, asset } = await setUpMessagingFixture()
			const sent = await createCaller(adminCtx).message.send({
				operationId: operation.id,
				targetType: 'asset',
				targetAssetId: asset.id,
				text: 'Lu ?',
			})

			await createCaller(memberCtx).message.markRead({ messageId: sent.id })
			const first = await createCaller(adminCtx).message.recipients({ messageId: sent.id })
			const firstReadAt = first.find((row) => row.assetId === asset.id)?.readers[0]?.readAt

			await createCaller(memberCtx).message.markRead({ messageId: sent.id })
			const second = await createCaller(adminCtx).message.recipients({ messageId: sent.id })
			expect(second.find((row) => row.assetId === asset.id)?.readers[0]?.readAt).toEqual(
				firstReadAt,
			)
		})
	})

	describe('Journal + Notification', () => {
		it('a PC message writes MESSAGE_SENT, bumped one TAK rung when urgent', async () => {
			const { adminCtx, operation } = await setUpMessagingFixture()

			await createCaller(adminCtx).message.send({
				operationId: operation.id,
				targetType: 'operation',
				text: 'Normal',
			})
			const normalEntries = await waitFor(async () => {
				const rows = await createCaller(adminCtx).logEntry.list({ operationId: operation.id })
				const row = rows.find((r) => r.code === 'MESSAGE_SENT' && r.content.includes('Normal'))
				return row ? rows : undefined
			})
			expect(normalEntries.find((r) => r.content.includes('Normal'))?.level).toBe('2')

			await createCaller(adminCtx).message.send({
				operationId: operation.id,
				targetType: 'operation',
				text: 'Urgent',
				urgent: true,
			})
			const urgentEntries = await waitFor(async () => {
				const rows = await createCaller(adminCtx).logEntry.list({ operationId: operation.id })
				const row = rows.find((r) => r.code === 'MESSAGE_SENT' && r.content.includes('Urgent'))
				return row ? rows : undefined
			})
			expect(urgentEntries.find((r) => r.content.includes('Urgent'))?.level).toBe('3')
		})

		it('a field message writes UPSTREAM_MESSAGE_SENT, never MESSAGE_SENT', async () => {
			const { adminCtx, memberCtx, operation, asset } = await setUpMessagingFixture()

			await createCaller(memberCtx).message.send({
				operationId: operation.id,
				targetType: 'asset',
				targetAssetId: asset.id,
				text: 'Bien reçu',
			})
			const entries = await waitFor(async () => {
				const rows = await createCaller(adminCtx).logEntry.list({ operationId: operation.id })
				const row = rows.find(
					(r) => r.code === 'UPSTREAM_MESSAGE_SENT' && r.content.includes('Bien reçu'),
				)
				return row ? rows : undefined
			})
			expect(
				entries.some((r) => r.code === 'MESSAGE_SENT' && r.content.includes('Bien reçu')),
			).toBe(false)
		})

		// This is what fait tenir la décision : the rules open the
		// "Tous" channel to any assigned Membre/Acteur, but the direction (not the
		// target) governs both the Journal code and delivery. Without
		// this, a collective "reçu" on a twelve-Moyen Opération would alert twelve
		// phones. `isDescending: false` here is what `useMessageNotifications`
		// (App Terrain) keys off to stay silent — it never fires a Notification for
		// an ascending message, whatever its target.
		it('a field message targeting "Tous" (operation) is still upstream — UPSTREAM_MESSAGE_SENT, isDescending false, no Notification producer', async () => {
			const { adminCtx, memberCtx, operation } = await setUpMessagingFixture()

			const sent = await createCaller(memberCtx).message.send({
				operationId: operation.id,
				targetType: 'operation',
				text: 'Bien reçu à tous',
			})
			expect(sent.isDescending).toBe(false)

			const entries = await waitFor(async () => {
				const rows = await createCaller(adminCtx).logEntry.list({ operationId: operation.id })
				const row = rows.find(
					(r) => r.code === 'UPSTREAM_MESSAGE_SENT' && r.content.includes('Bien reçu à tous'),
				)
				return row ? rows : undefined
			})
			expect(
				entries.some((r) => r.code === 'MESSAGE_SENT' && r.content.includes('Bien reçu à tous')),
			).toBe(false)
		})
	})

	describe('message router — realtime + fetch-path parity', () => {
		it('message.send emits message.created on the shared bus with the author’s name', async () => {
			const { adminCtx, operation } = await setUpMessagingFixture()
			const subscription = await createCaller(adminCtx).realtime.subscribe({
				operationId: operation.id,
			})
			const iterator = subscription[Symbol.asyncIterator]()
			const nextEvent = nextEventOfType(iterator, 'message.created')

			const sent = await createCaller(adminCtx).message.send({
				operationId: operation.id,
				targetType: 'operation',
				text: 'Diffusion générale',
			})

			const event = await nextEvent
			await iterator.return?.()
			expect(event).toMatchObject({
				type: 'message.created',
				id: sent.id,
				text: 'Diffusion générale',
				authorName: 'Router Test User',
			})
		})
	})
})
