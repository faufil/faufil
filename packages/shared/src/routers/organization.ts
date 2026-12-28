import { and, assetStatusTemplates, auth, authMembers, db, eq, organizations } from '@faufil/db'
import {
	type ActivityId,
	type ActivityLocale,
	DEFAULT_ACTIVITY_ID,
	DEFAULT_ACTIVITY_LOCALE,
	type Organization,
	type OrganizationRole,
	type OrganizationTier,
	addTypesFromActivityInputSchema,
	addTypesFromActivityResultSchema,
	createOrganizationInputSchema,
	generateId,
	organizationRoleSchema,
	organizationSchema,
	updateAppLockPolicyInputSchema,
	updateOrganizationInputSchema,
	updateRetentionPolicyInputSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { insertActivityTypes } from '../activity-types'
import { ASSET_STATUS_DEFAULT_SEED } from '../asset-status-defaults'
import { getOrgRole, requireOrgRole } from '../authorization'
import { insertReturning } from '../db-helpers'
import { isSelfHosted } from '../deployment-mode'
import { describeRetentionWindow } from '../history-retention'
import { findLiveOrganization } from '../live-organization'
import { canReadOrganization } from '../organization-access'
import { logOrganizationAuditEvent } from '../organization-audit-log'
import { deleteOrganization } from '../organization-deletion'
import { findTrialOrganizationDeletionDate } from '../organization-trial-deletion'
import { protectedProcedure, router } from '../trpc'
import { organizationConsumptionProcedure } from './organization-consumption'
import { toSetupError } from './setup-error'

// The audit description names both sides of the change, the
// exact trace a security questionnaire asks for ("who disabled the lock, and
// when?"). `null` reads as "désactivé", not "null".
function describeAppLockDelay(seconds: number | null): string {
	if (seconds === null) return 'désactivé'
	if (seconds === 0) return 'immédiat'
	return `${seconds}s`
}

// The constrained (exactly-5, one per lifecycle `code`) Asset
// Status template tier, seeded on every new Organization alongside the Type
// Types of the chosen Activity (activity-types.ts) and matching the backfill of existing Organizations.
// `label` starts **null** ("not customized"): the client resolves
// `assets.statusDefaults.<code>` per locale, and an Organization Éditeur/Admin
// can set a verbatim label (and recolor) via the org editor. Copied
// wholesale into an Operation's asset_status_definitions at operation.create.
// Relabel/recolor only — never add or remove (the `unique (org, code)` index and
// the application layer enforce the fixed 5).
// The colors come from `ASSET_STATUS_DEFAULT_SEED`, the one array this
// module and operation.ts's `DEFAULT_ASSET_STATUSES` both derive from now.
const DEFAULT_ASSET_STATUS_TEMPLATES = ASSET_STATUS_DEFAULT_SEED

// The Organization-creation core, extracted so it has exactly one
// home: `create` (an authenticated user spinning up their own Org) and the
// first-run `/setup` wizard / cloud provisioning (setupRouter) both call it,
// rather than duplicating the three default-template seeds. `ownerUserId` becomes
// the Org's ADMIN automatically (Better Auth `defaultValue`, see auth.ts) — there
// is deliberately no role pre-check here, the caller owns that decision.
export async function provisionOrganization(input: {
	ownerUserId: string
	name: string
	tag: string
	logoUrl?: string | null
	tier?: OrganizationTier
	activity?: ActivityId // `general` when absent
	locale?: ActivityLocale // language of the copied Type names, `fr` when absent
}): Promise<Organization> {
	const authOrg = await auth.api.createOrganization({
		body: { name: input.name, slug: input.tag, userId: input.ownerUserId },
	})
	if (!authOrg) {
		throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Failed to create organization' })
	}

	const id = generateId()
	const row = await insertReturning(
		db
			.insert(organizations)
			.values({
				id,
				betterAuthOrganizationId: authOrg.id,
				name: input.name,
				tag: input.tag,
				logoUrl: input.logoUrl ?? undefined,
				tier: input.tier,
			})
			.returning(),
	)
	// The Activity's Types, in catalogue order.
	await db.transaction((tx) =>
		insertActivityTypes(tx, {
			organizationId: id,
			activity: input.activity ?? DEFAULT_ACTIVITY_ID,
			locale: input.locale ?? DEFAULT_ACTIVITY_LOCALE,
		}),
	)
	// The constrained Asset Status template tier (label starts
	// null = "not customized"), mirroring the backfill of existing orgs.
	await db.insert(assetStatusTemplates).values(
		DEFAULT_ASSET_STATUS_TEMPLATES.map((template) => ({
			id: generateId(),
			organizationId: id,
			label: null,
			...template,
		})),
	)

	return { ...row, betterAuthOrganizationId: authOrg.id }
}

export const organizationRouter = router({
	// « Ajouter depuis une activité » — the chosen Types at the end of the Modèles, in one
	// transaction; a name already in a list is skipped. Same rights as creating a template.
	addTypesFromActivity: protectedProcedure
		.input(addTypesFromActivityInputSchema)
		.output(addTypesFromActivityResultSchema)
		.mutation(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.organizationId, ['EDITOR', 'ADMIN'])
			return db.transaction((tx) =>
				insertActivityTypes(tx, {
					organizationId: input.organizationId,
					activity: input.activity,
					locale: input.locale,
					selection: input,
				}),
			)
		}),

	create: protectedProcedure
		.input(createOrganizationInputSchema)
		.output(organizationSchema)
		.mutation(({ ctx, input }) => {
			// On the managed cloud tier, Organization creation is
			// exclusively the provision:org CLI's job (invite-only via the waitlist,
			// Tier fixed by Faufil at that moment). Left open, this self-service
			// mutation would let any authenticated user spin up an extra Org on a
			// shared instance — and since `tier` is a caller-supplied optional
			// input, self-assign one. Self-hosted keeps this open. Guarded server-side,
			// never trust the client's own hiding of the button.
			if (!isSelfHosted()) {
				throw new TRPCError({
					code: 'FORBIDDEN',
					message: 'Organization creation is not available on this instance.',
				})
			}
			return provisionOrganization({
				ownerUserId: ctx.session.user.id,
				name: input.name,
				tag: input.tag,
				logoUrl: input.logoUrl,
				tier: input.tier,
				activity: input.activity,
				locale: input.locale,
			}).catch((error) => Promise.reject(toSetupError(error))) // TAG_TAKEN
		}),

	// Scoped to the caller's own ACTIVE memberships (an inner join on their
	// authMembers row) — each row also carries the caller's role in that
	// Organization for the client to use for read/write UI gating.
	list: protectedProcedure
		.output(z.array(organizationSchema.extend({ myRole: organizationRoleSchema })))
		.query(async ({ ctx }) => {
			const rows = await db
				.select({
					id: organizations.id,
					betterAuthOrganizationId: organizations.betterAuthOrganizationId,
					name: organizations.name,
					tag: organizations.tag,
					logoUrl: organizations.logoUrl,
					tier: organizations.tier,
					appLockDelaySeconds: organizations.appLockDelaySeconds,
					retentionWindowDays: organizations.retentionWindowDays,
					createdAt: organizations.createdAt,
					updatedAt: organizations.updatedAt,
					myRole: authMembers.organizationRole,
				})
				.from(organizations)
				.innerJoin(
					authMembers,
					and(
						eq(authMembers.organizationId, organizations.betterAuthOrganizationId),
						eq(authMembers.userId, ctx.session.user.id),
						eq(authMembers.membershipStatus, 'ACTIVE'),
					),
				)
			// authMembers.organizationRole is a plain text column (not a pg enum) —
			// same cast requireOrgRole/getOrgRole already rely on elsewhere.
			// The inner join already drops an emptied Organization (no Better Auth id).
			return rows.flatMap(({ betterAuthOrganizationId, ...row }) =>
				betterAuthOrganizationId === null
					? []
					: [{ ...row, betterAuthOrganizationId, myRole: row.myRole as OrganizationRole }],
			)
		}),

	// ACTIVE member, or member of an Operation it owns; anyone else gets
	// `null` like an unknown id. Reports myRole (null if not a member).
	get: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(
			organizationSchema
				.extend({
					myRole: organizationRoleSchema.nullable(),
					trialDeletionAt: z.date().nullable(),
					blockedAt: z.date().nullable(),
				})
				.nullable(),
		)
		.query(async ({ ctx, input }) => {
			const row = await findLiveOrganization(input.id)
			if (!row) return null
			if (!(await canReadOrganization(ctx.session, input.id))) return null
			const myRole = await getOrgRole(ctx.session, input.id)
			const trialDeletionAt = myRole && (await findTrialOrganizationDeletionDate(row.id, row.tier))
			const blockedAt = myRole ? row.blockedAt : null
			return { ...row, myRole, trialDeletionAt, blockedAt } // For members only
		}),

	consumption: organizationConsumptionProcedure, // Consommation page, admin-only.
	update: protectedProcedure
		.input(updateOrganizationInputSchema)
		.output(organizationSchema)
		.mutation(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.id, ['EDITOR', 'ADMIN'])

			const { id, ...changes } = input
			await db.update(organizations).set(changes).where(eq(organizations.id, id))

			const row = await findLiveOrganization(id)
			if (!row) throw new TRPCError({ code: 'NOT_FOUND' })
			return row
		}),

	// ADMIN only, unlike `update`'s EDITOR/ADMIN gate: destroying the
	// Organization outright is a bigger act than renaming it, and every other
	// destructive/sensitive Organization write (updateAppLockPolicy,
	// updateRetentionPolicy) already draws that same narrower line.
	delete: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.id, ['ADMIN'])
			const organization = await findLiveOrganization(input.id)
			if (!organization) throw new TRPCError({ code: 'NOT_FOUND' })
			// Its History stays in the Operations it shares with others.
			await deleteOrganization({
				organizationId: input.id,
				actorUserId: ctx.session.user.id,
				origin: ctx.origin,
				audit: {
					action: 'organization.deleted',
					description: `Suppression de l'Organisation ${organization.name} (${organization.tag})`,
				},
			})
		}),

	// The first Politique d'Organisation.
	// Admin-only (narrower than `update`'s EDITOR/ADMIN gate): the arbitrage
	// between security friction and speed on the ground belongs to the
	// responsable de traitement, not to an Éditeur. Every change is journalized
	// in organizationAuditLog with the old and new value — the
	// audit write is awaited, not fire-and-forget, so a failed write fails the
	// mutation rather than silently losing the trace.
	updateAppLockPolicy: protectedProcedure
		.input(updateAppLockPolicyInputSchema)
		.output(organizationSchema)
		.mutation(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.id, ['ADMIN'])

			const existing = await findLiveOrganization(input.id)
			if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })

			await db
				.update(organizations)
				.set({ appLockDelaySeconds: input.appLockDelaySeconds })
				.where(eq(organizations.id, input.id))

			await logOrganizationAuditEvent({
				organizationId: input.id,
				actorUserId: ctx.session.user.id,
				action: 'APP_LOCK_POLICY_UPDATED',
				description: `Verrou applicatif modifié : ${describeAppLockDelay(existing.appLockDelaySeconds)} → ${describeAppLockDelay(input.appLockDelaySeconds)}`,
			})

			const row = await findLiveOrganization(input.id)
			if (!row) throw new TRPCError({ code: 'NOT_FOUND' })
			return row
		}),

	// The second Politique d'Organisation, same shape
	// and same Admin-only gate as `updateAppLockPolicy` above: the retention
	// window is a responsable-de-traitement arbitrage, not an Éditeur one.
	updateRetentionPolicy: protectedProcedure
		.input(updateRetentionPolicyInputSchema)
		.output(organizationSchema)
		.mutation(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.id, ['ADMIN'])

			const existing = await findLiveOrganization(input.id)
			if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })

			await db
				.update(organizations)
				.set({ retentionWindowDays: input.retentionWindowDays })
				.where(eq(organizations.id, input.id))

			await logOrganizationAuditEvent({
				organizationId: input.id,
				actorUserId: ctx.session.user.id,
				action: 'RETENTION_POLICY_UPDATED',
				description: `Fenêtre de rétention modifiée : ${describeRetentionWindow(existing.retentionWindowDays)} → ${describeRetentionWindow(input.retentionWindowDays)}`,
			})

			const row = await findLiveOrganization(input.id)
			if (!row) throw new TRPCError({ code: 'NOT_FOUND' })
			return row
		}),
})
