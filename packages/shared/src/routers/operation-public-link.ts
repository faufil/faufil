// The public read-only demo link. Mirrors operation-join-link.ts's
// shape closely (list/create/revoke, logSystemEvent, requireRow, a
// left-joined creator email) with these departures:
// Admin-only throughout, TRAINING-only `create`, a service account provisioned
// server-side instead of a visitor-supplied identity, and a `rotate` mutation
// (a Join Link has no equivalent — it's reusable forever, this one's secret is
// meant to turn over).
import { randomBytes } from 'node:crypto'

import { and, auth, db, eq, isNull, operationMembers, operationPublicLinks, users } from '@faufil/db'
import {
	createOperationPublicLinkInputSchema,
	generateId,
	operationPublicLinkSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOperationRole, requireTrainingOperationAdminScope } from '../authorization'
import { requireRow } from '../db-helpers'
import { revokePublicLinkAndSessions } from '../operation-public-link-revoke'
import { generatePublicLinkSecret, hashPublicLinkSecret } from '../operation-public-link-secret'
import { assertOperationOwnerNotBlocked, assertOrganizationNotBlocked } from '../organization-block'
import { logSystemEvent } from '../system-journal'
import { protectedProcedure, router } from '../trpc'

// list/create/rotate/revoke all surface who created a link, same "left join
// since createdBy is set null if that User is later removed" precedent as
// operation-join-link.ts's own joinLinkWithCreatorSchema.
const publicLinkWithCreatorSchema = operationPublicLinkSchema.extend({
	createdByEmail: z.string().nullable(),
})

// Deliberately NEVER selects `secretHash` — it must never leave the server,
// same "the hash is the authentication path, not a display value" reasoning
// as trackers'/tracker.ts's own secretHash handling.
function selectPublicLinkWithCreator() {
	return db
		.select({
			id: operationPublicLinks.id,
			operationId: operationPublicLinks.operationId,
			label: operationPublicLinks.label,
			secret: operationPublicLinks.secret,
			serviceUserId: operationPublicLinks.serviceUserId,
			revokedAt: operationPublicLinks.revokedAt,
			viewCount: operationPublicLinks.viewCount,
			lastViewedAt: operationPublicLinks.lastViewedAt,
			createdBy: operationPublicLinks.createdBy,
			operationType: operationPublicLinks.operationType,
			createdAt: operationPublicLinks.createdAt,
			updatedAt: operationPublicLinks.updatedAt,
			createdByEmail: users.email,
		})
		.from(operationPublicLinks)
		.leftJoin(users, eq(users.id, operationPublicLinks.createdBy))
}

// A synthetic, collision-safe email for the service
// account this link carries (`faufil.invalid`, older accounts keep `navis.invalid`).
// `.invalid` is RFC 2606's reserved "guaranteed never delegated" TLD: it can never collide with a real
// deliverable inbox (unlike a made-up-looking but technically registrable
// domain would risk), and the link's own id in the local part makes the
// account traceable back to exactly one row without a second lookup table.
// This account is never meant to receive mail — the exchange route mints its
// session through the magic-link plugin's verify half directly, never through
// an actual send (see packages/db/src/auth.ts's SERVICE_ACCOUNT_MAGIC_LINK_CLIENT
// branch).
function buildServiceAccountEmail(linkId: string): string {
	return `public-link-${linkId}@faufil.invalid`
}

export const operationPublicLinkRouter = router({
	// Active (non-revoked) Operation Public Links, Admin-only. This
	// departs from Join Link's "any logged-in caller" here too: this
	// list carries plaintext secrets (for TRAINING links), so it's gated the
	// same as create/rotate/revoke, not left open like operationJoinLink.list.
	list: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(z.array(publicLinkWithCreatorSchema))
		.query(async ({ ctx, input }) => {
			await requireOperationRole(ctx.session, input.operationId, ['ADMIN'])
			return selectPublicLinkWithCreator().where(
				and(
					eq(operationPublicLinks.operationId, input.operationId),
					isNull(operationPublicLinks.revokedAt),
				),
			)
		}),

	create: protectedProcedure
		.input(createOperationPublicLinkInputSchema)
		.output(publicLinkWithCreatorSchema)
		.mutation(async ({ ctx, input }) => {
			const operation = await requireTrainingOperationAdminScope(ctx.session, input.operationId)
			await assertOrganizationNotBlocked(operation.owningOrganizationId)

			const linkId = generateId()
			// `auth.api.signUpEmail` can't run inside the Drizzle transaction below —
			// it's a separate Better Auth call, not a Drizzle query (same
			// non-atomicity apps/api/src/provision-org.ts already lives with). Create
			// the account first, then compensate with a manual delete if anything
			// after it fails.
			const signUp = await auth.api.signUpEmail({
				body: {
					email: buildServiceAccountEmail(linkId),
					password: randomPassword(),
					name: `Lien public — ${input.label}`,
				},
			})

			try {
				const secret = generatePublicLinkSecret()
				const secretHash = hashPublicLinkSecret(secret)

				await db.transaction(async (tx) => {
					await tx.insert(operationPublicLinks).values({
						id: linkId,
						operationId: input.operationId,
						label: input.label,
						secretHash,
						// Already known-TRAINING here (requireTrainingOperationAdminScope
						// just confirmed it) — the snapshot and the plaintext secret agree
						// by construction.
						secret,
						serviceUserId: signUp.user.id,
						operationType: operation.type,
						createdBy: ctx.session.user.id,
					})
					await tx.insert(operationMembers).values({
						id: generateId(),
						operationId: input.operationId,
						userId: signUp.user.id,
						// Not null: `canReadMessage` (packages/domain/src/message.ts)
						// only grants an OBSERVER org-wide reach when
						// `organizationId` matches the target's owner organization —
						// this is what makes the demo visitor read everything in a
						// mono-org demo.
						organizationId: operation.owningOrganizationId,
						role: 'OBSERVER',
					})
				})
			} catch (error) {
				await db
					.delete(users)
					.where(eq(users.id, signUp.user.id))
					.catch(() => {})
				throw error
			}

			const [insertedRow] = await selectPublicLinkWithCreator().where(
				eq(operationPublicLinks.id, linkId),
			)
			const row = requireRow(insertedRow)

			logSystemEvent({
				operationId: row.operationId,
				actorId: ctx.session.user.id,
				code: 'OPERATION_PUBLIC_LINK_CREATED',
				description: `Lien public créé (« ${row.label} »).`,
				visibility: 'OPERATION',
				targetType: 'operationPublicLink',
				targetId: row.id,
				targetLabel: row.label,
			})
			return row
		}),

	// Turns the secret over in place — `id`/`label`/`serviceUserId`/`viewCount`/
	// `lastViewedAt` all survive untouched ("régénérer,
	// c'est faire tourner le secret sur place", not create a new row).
	rotate: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(publicLinkWithCreatorSchema)
		.mutation(async ({ ctx, input }) => {
			const [link] = await db
				.select()
				.from(operationPublicLinks)
				.where(eq(operationPublicLinks.id, input.id))
			if (!link) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireOperationRole(ctx.session, link.operationId, ['ADMIN'])
			await assertOperationOwnerNotBlocked(link.operationId)

			const newSecret = generatePublicLinkSecret()
			const newSecretHash = hashPublicLinkSecret(newSecret)
			// Re-derived from THIS row's own operationType snapshot, not by
			// re-checking the live Operation — the snapshot is the source of truth
			// for this invariant (see the schema's header comment).
			const secretToStore = link.operationType === 'TRAINING' ? newSecret : null

			await db
				.update(operationPublicLinks)
				.set({ secretHash: newSecretHash, secret: secretToStore })
				.where(eq(operationPublicLinks.id, link.id))

			const [row] = await selectPublicLinkWithCreator().where(eq(operationPublicLinks.id, link.id))
			const result = requireRow(row)

			logSystemEvent({
				operationId: result.operationId,
				actorId: ctx.session.user.id,
				code: 'OPERATION_PUBLIC_LINK_ROTATED',
				description: `Lien public régénéré (« ${result.label} »).`,
				visibility: 'OPERATION',
				targetType: 'operationPublicLink',
				targetId: result.id,
				targetLabel: result.label,
			})
			return result
		}),

	// Sets revokedAt AND neutralizes the service account (session
	// revocation, the established mechanism for cutting access immediately
	// in this codebase) — a live visitor session for this link dies immediately,
	// on top of the exchange route refusing all future exchanges once
	// `revokedAt` is set.
	revoke: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(publicLinkWithCreatorSchema)
		.mutation(async ({ ctx, input }) => {
			const [link] = await db
				.select()
				.from(operationPublicLinks)
				.where(eq(operationPublicLinks.id, input.id))
			if (!link) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireOperationRole(ctx.session, link.operationId, ['ADMIN'])

			await revokePublicLinkAndSessions(link)

			const [row] = await selectPublicLinkWithCreator().where(eq(operationPublicLinks.id, link.id))
			const result = requireRow(row)

			logSystemEvent({
				operationId: result.operationId,
				actorId: ctx.session.user.id,
				code: 'OPERATION_PUBLIC_LINK_REVOKED',
				description: `Lien public révoqué (« ${result.label} »).`,
				visibility: 'OPERATION',
				targetType: 'operationPublicLink',
				targetId: result.id,
				targetLabel: result.label,
			})
			return result
		}),
})

// Throwaway password — same pattern as apps/api/src/provision-org.ts/join-account.ts:
// the account is passwordless in practice, only ever entered via the exchange
// route's magic-link mint.
function randomPassword(): string {
	return randomBytes(32).toString('base64url')
}
