// Instance Manager surface for the Organization provisioning
// invite: list/create/revoke, same IM-gated CRUD shape as instanceAdmin.ts's
// listManagers/grant/revoke. The claim itself (public GET + account/Organization
// creation) is deliberately NOT here: it's pre-auth, no session to thread through
// a tRPC context, same rationale as join-account.ts/waitlist.ts — it lives in
// apps/api/src/org-invite.ts instead.
import { db, desc, eq, organizationProvisioningInvites, organizations, users } from '@faufil/db'
import {
	DEFAULT_ORGANIZATION_PROVISIONING_INVITE_EXPIRY_DAYS,
	type OrganizationProvisioningInvite,
	apiKeyInviteTiers,
	createOrganizationProvisioningInviteInputSchema,
	generateId,
	organizationProvisioningInviteSchema,
	resolveOrganizationProvisioningInviteStatus,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireInstanceManager } from '../authorization'
import { requireRow } from '../db-helpers'
import { logInstanceAuditEvent } from '../instance-audit'
import { auditRecipient } from '../invite-audit-recipient'
import { sendProvisioningInviteEmail } from '../provisioning-invite-email'
import { protectedOrApiKeyProcedure, protectedProcedure, router } from '../trpc'

// Left joins: `createdBy` is `set null` once that User is removed.
function selectInviteWithCreator() {
	return db
		.select({
			id: organizationProvisioningInvites.id,
			email: organizationProvisioningInvites.email,
			tier: organizationProvisioningInvites.tier,
			expiresAt: organizationProvisioningInvites.expiresAt,
			usedAt: organizationProvisioningInvites.usedAt,
			revokedAt: organizationProvisioningInvites.revokedAt,
			organizationId: organizationProvisioningInvites.organizationId,
			createdBy: organizationProvisioningInvites.createdBy,
			createdByEmail: users.email,
			createdByName: users.name,
			organizationName: organizations.name,
			organizationTag: organizations.tag,
			organizationLogoUrl: organizations.logoUrl,
			createdAt: organizationProvisioningInvites.createdAt,
			updatedAt: organizationProvisioningInvites.updatedAt,
		})
		.from(organizationProvisioningInvites)
		.leftJoin(users, eq(users.id, organizationProvisioningInvites.createdBy))
		.leftJoin(organizations, eq(organizations.id, organizationProvisioningInvites.organizationId))
}

type InviteRow = Omit<OrganizationProvisioningInvite, 'status'>

function withStatus(row: InviteRow, now: Date): OrganizationProvisioningInvite {
	return { ...row, status: resolveOrganizationProvisioningInviteStatus(row, now) }
}

export const organizationProvisioningInviteRouter = router({
	// Every invite ever issued, most recent first, with its computed state. No filter: the
	// panel is the whole registry, same precedent as instanceAdmin.listManagers.
	list: protectedProcedure
		.output(z.array(organizationProvisioningInviteSchema))
		.query(async ({ ctx }) => {
			await requireInstanceManager(ctx.session)
			const now = new Date()
			const rows = await selectInviteWithCreator().orderBy(
				desc(organizationProvisioningInvites.createdAt),
			)
			return rows.map((row) => withStatus(row, now))
		}),

	// One of the only procedures an instance API key can reach (closed list):
	// the key must carry `provisioningInvite:create:<tier>` for exactly the requested
	// Tier. The owner's own guard (still an Instance Manager) applies on top, so
	// demoting the owner silences their keys.
	create: protectedOrApiKeyProcedure
		.input(createOrganizationProvisioningInviteInputSchema)
		.output(organizationProvisioningInviteSchema)
		.mutation(async ({ ctx, input }) => {
			if (ctx.apiKey && !apiKeyInviteTiers(ctx.apiKey.permissions).includes(input.tier)) {
				throw new TRPCError({ code: 'FORBIDDEN', cause: { code: 'API_KEY_NOT_PERMITTED' } })
			}
			await requireInstanceManager(ctx.session)

			const id = generateId()
			const email = input.email.trim().toLowerCase()
			const days = input.expiresInDays ?? DEFAULT_ORGANIZATION_PROVISIONING_INVITE_EXPIRY_DAYS
			const expiresAt = new Date(Date.now() + days * 86_400_000)
			await db.insert(organizationProvisioningInvites).values({
				id,
				email,
				tier: input.tier,
				expiresAt,
				createdBy: ctx.session.user.id,
			})

			const row = requireRow(
				(await selectInviteWithCreator().where(eq(organizationProvisioningInvites.id, id)))[0],
			)
			const withStatusRow = withStatus(row, new Date())

			await logInstanceAuditEvent({
				actorUserId: ctx.session.user.id,
				origin: ctx.origin,
				action: 'organizationProvisioningInvite.created',
				targetType: 'organizationProvisioningInvite',
				targetId: id,
				metadata: ctx.apiKey ? { apiKeyId: ctx.apiKey.id } : null,
				description: `Émission d'une invitation d'Organisation${auditRecipient(email, input.tier)} (Tier ${input.tier})`,
			})

			// After insert and audit: a mail failure leaves a copyable invite.
			if (input.sendEmail) {
				await sendProvisioningInviteEmail(email, id, expiresAt, input)
			}
			return withStatusRow
		}),

	revoke: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(organizationProvisioningInviteSchema)
		.mutation(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)

			const [invite] = await db
				.select()
				.from(organizationProvisioningInvites)
				.where(eq(organizationProvisioningInvites.id, input.id))
			if (!invite) throw new TRPCError({ code: 'NOT_FOUND' })

			await db
				.update(organizationProvisioningInvites)
				.set({ revokedAt: new Date() })
				.where(eq(organizationProvisioningInvites.id, input.id))

			const row = requireRow(
				(
					await selectInviteWithCreator().where(eq(organizationProvisioningInvites.id, input.id))
				)[0],
			)
			const withStatusRow = withStatus(row, new Date())

			await logInstanceAuditEvent({
				actorUserId: ctx.session.user.id,
				origin: ctx.origin,
				action: 'organizationProvisioningInvite.revoked',
				targetType: 'organizationProvisioningInvite',
				targetId: input.id,
				description: `Révocation de l'invitation d'Organisation${auditRecipient(invite.email, invite.tier)} (Tier ${invite.tier})`,
			})
			return withStatusRow
		}),
})
