import {
	and,
	asc,
	assetStatusDefinitions,
	assetStatusTemplates,
	assetTypeTemplates,
	assetTypes,
	db,
	desc,
	eq,
	inArray,
	mapLayerTemplates,
	mapLayers,
	operationMembers,
	operationOrganizations,
	operations,
	organizations,
	poiTypeTemplates,
	poiTypes,
	teams,
	zoneTypeTemplates,
	zoneTypes,
} from '@faufil/db'
import {
	type AssetStatusCode,
	type UpdateOperationInput,
	createOperationInputSchema,
	generateId,
	operationOrganizationSummarySchema,
	operationSchema,
	operationStatsSchema,
	updateOperationInputSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { ASSET_STATUS_DEFAULT_SEED } from '../asset-status-defaults'
import { requireOperationMembership, requireOperationRole, requireOrgRole } from '../authorization'
import { insertReturning } from '../db-helpers'
import { operationCloseWarnings, operationCloseWarningsSchema } from '../operation-close-warnings'
import { afterOperationClosed } from '../operation-closure'
import { deleteOperation } from '../operation-deletion'
import { logOperationUpdateJournal } from '../operation-journal'
import { trialPlannedEndForUpdate } from '../operation-planned-end'
import { assertBlockAllowsStatus, assertOrganizationNotBlocked } from '../organization-block'
import { assertTrialMayCreateOperation } from '../trial-one-operation'
import { protectedProcedure, router } from '../trpc'
import { recordWorkspaceEntry } from '../workspace-entry'
import { operationListInputSchema, queryOperationList } from './operation-list-query'
import { attachOperationStats, derivePerimeter } from './operation-stats'

// An Operation's statuses are copied from the owning Organization's
// asset_status_templates at create; this list is only the fallback for an Organization
// with no template rows (`label: null` there, so each status reads
// `assets.statusDefaults.<code>`). Colors come from ASSET_STATUS_DEFAULT_SEED; the
// French labels, keyed by `code`, document the historical seed wording.
const DEFAULT_ASSET_STATUS_LABELS = {
	available: 'Disponible',
	en_route: 'En route',
	active: 'Actif',
	unavailable: 'Indisponible',
	out_of_service: 'Hors service',
} as const satisfies Record<AssetStatusCode, string>

const DEFAULT_ASSET_STATUSES = ASSET_STATUS_DEFAULT_SEED.map((status) => ({
	...status,
	label: DEFAULT_ASSET_STATUS_LABELS[status.code],
})) satisfies ReadonlyArray<{
	label: string
	color: string
	isReserved: boolean
	code: AssetStatusCode
}>

// Fallback for callers that don't pass `defaultTeamName` (e.g. tests, direct
// API use) — the frontend normally supplies the translated `teams.defaultName`
// i18n string instead (no server-side locale to evaluate it against here).
const DEFAULT_TEAM_NAME = 'Team 1'

// The four flat `perimeter*` columns (schema.ts) are the DB
// shape; `operationSchema` exposes them nested as one `perimeter` object (or
// `null`), matching updateOperationInputSchema's input shape. Every place that
// returns an `operations` row to a caller goes through this so the two shapes
// never drift apart.
function toOperationOutput(row: typeof operations.$inferSelect) {
	const { perimeterWest, perimeterSouth, perimeterEast, perimeterNorth, ...rest } = row
	return { ...rest, perimeter: derivePerimeter(row) }
}

// Operation Role (not Organization Role) now gates Operation-level
// writes: only an Operation Admin may update/delete the Operation itself.
async function requireOperationAdmin(
	session: Parameters<typeof requireOperationRole>[0],
	operationId: string,
): Promise<typeof operations.$inferSelect> {
	const [existing] = await db.select().from(operations).where(eq(operations.id, operationId))
	if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
	if (!existing.owningOrganizationId) {
		// Owning Organization was dissolved — read-only on
		// global settings until a platform admin reassigns; this is about the
		// Operation itself, independent of who holds what Operation Role.
		throw new TRPCError({
			code: 'FORBIDDEN',
			message: 'Operation is read-only: owning organization was dissolved',
		})
	}
	await requireOperationRole(session, operationId, ['ADMIN'])
	return existing
}

type OperationRow = typeof operations.$inferSelect

// `perimeter` travels nested in the contract but flat on the row (see toOperationOutput):
// undefined leaves the four columns untouched, `null` clears all four, an object sets all four.
function perimeterColumns(perimeter: UpdateOperationInput['perimeter']) {
	if (perimeter === undefined) return {}
	const { west, south, east, north } = perimeter ?? {
		west: null,
		south: null,
		east: null,
		north: null,
	}
	return { perimeterWest: west, perimeterSouth: south, perimeterEast: east, perimeterNorth: north }
}

// activatedAt is stamped the first time status becomes ACTIVE and never moved
// afterwards (not even by a re-sent 'ACTIVE'): it says when the Operation *began*.
// closedAt follows the same rule for CLOSED, but a reopen (status leaving
// CLOSED) resets it to null, otherwise a reopen-then-reclose anchors the retention sweep's
// cutoff to the *first* closure. This only moves closedAt forward or clears it, never
// backdates a sweep that already ran.
function lifecycleStamps(existing: OperationRow, status: UpdateOperationInput['status']) {
	const reopening =
		status !== undefined &&
		status !== 'CLOSED' &&
		existing.status === 'CLOSED' &&
		existing.closedAt !== null
	const activatedAt = status === 'ACTIVE' && existing.activatedAt === null ? new Date() : undefined
	let closedAt: Date | null | undefined
	if (status === 'CLOSED' && existing.closedAt === null) closedAt = new Date()
	else if (reopening) closedAt = null
	return { activatedAt, closedAt, reopening }
}

// `historyAnonymizedAt` gates `loadCandidates` with an `isNull` check (history-retention.ts):
// once set it excludes the Operation from every future sweep. A reopen clears it alongside
// closedAt, or nominative data added after the reopen could never be anonymized, even though
// the second closure gets a brand-new closedAt and retention window.
function lifecycleColumns(
	{ activatedAt, closedAt, reopening }: ReturnType<typeof lifecycleStamps>,
	plannedEndAt: Date | undefined,
) {
	return {
		...(activatedAt ? { activatedAt } : {}),
		...(plannedEndAt ? { plannedEndAt } : {}),
		...(closedAt !== undefined ? { closedAt } : {}),
		...(reopening ? { historyAnonymizedAt: null } : {}),
	}
}

export const operationRouter = router({
	create: protectedProcedure
		.input(createOperationInputSchema)
		.output(operationSchema)
		.mutation(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.owningOrganizationId, ['EDITOR', 'ADMIN'])

			// Every insert below (Operation, seeded rows, default Team, Type Template copies) lands in
			// one transaction: a failure partway must never leave an Operation missing one of them.
			return db.transaction(async (tx) => {
				await assertOrganizationNotBlocked(input.owningOrganizationId, tx)
				await assertTrialMayCreateOperation(tx, input.owningOrganizationId)
				const id = generateId()
				const row = await insertReturning(
					tx
						.insert(operations)
						.values({
							id,
							name: input.name,
							owningOrganizationId: input.owningOrganizationId,
							type: input.type,
							// On in a new Operation, existing ones keep the default.
							tourAutoAdvanceEnabled: true,
						})
						.returning(),
				)
				await tx.insert(operationOrganizations).values({
					id: generateId(),
					operationId: id,
					organizationId: input.owningOrganizationId,
				})
				// Creator becomes Operation Admin automatically (§2.3.4), scoped to the
				// owning Organization they created it through.
				await tx.insert(operationMembers).values({
					id: generateId(),
					operationId: id,
					userId: ctx.session.user.id,
					organizationId: input.owningOrganizationId,
					role: 'ADMIN',
				})
				// Seed this Operation's Asset Status definitions by
				// copying the owning Organization's asset_status_templates wholesale,
				// exactly as the Type Template copies below (label as-is: null = "not
				// customized" → resolved per locale, non-null = verbatim override). The
				// hardcoded DEFAULT_ASSET_STATUSES is only a defensive fallback for an
				// Organization with no template rows (unreachable since the status backfill and
				// org.create seeding), seeded with `label: null` so it too resolves per
				// locale. Same `.length > 0` guard as the Type copies.
				const orgAssetStatusTemplates = await tx
					.select()
					.from(assetStatusTemplates)
					.where(eq(assetStatusTemplates.organizationId, input.owningOrganizationId))
				await tx.insert(assetStatusDefinitions).values(
					orgAssetStatusTemplates.length > 0
						? orgAssetStatusTemplates.map((template) => ({
								id: generateId(),
								operationId: id,
								code: template.code,
								label: template.label,
								color: template.color,
								isReserved: template.isReserved,
							}))
						: DEFAULT_ASSET_STATUSES.map((status) => ({
								id: generateId(),
								operationId: id,
								code: status.code,
								label: null,
								color: status.color,
								isReserved: status.isReserved,
							})),
				)

				// Every Operation ships with one Team ready to receive Assets — same
				// rationale as the Type Template copy below, one less manual step before
				// the operator can start organizing their roster.
				// The first (and only) Team of a fresh Operation, so
				// `position: 0` needs no scope query to derive.
				await tx.insert(teams).values({
					id: generateId(),
					operationId: id,
					organizationId: input.owningOrganizationId,
					name: input.defaultTeamName ?? DEFAULT_TEAM_NAME,
					position: 0,
				})

				// The flagged "assetType" follow-up: copy the owning Organization's
				// Asset/POI Type templates wholesale into this Operation's own,
				// independently-editable copies. A guard on `.length` because inserting
				// an empty array is invalid in Drizzle, not because an empty template
				// list is unexpected.
				// Ordered source read, and `position` travels
				// with the snapshot like any other field (same as the POI copy).
				const orgAssetTypeTemplates = await tx
					.select()
					.from(assetTypeTemplates)
					.where(eq(assetTypeTemplates.organizationId, input.owningOrganizationId))
					.orderBy(
						asc(assetTypeTemplates.position),
						asc(assetTypeTemplates.createdAt),
						asc(assetTypeTemplates.id),
					)
				if (orgAssetTypeTemplates.length > 0) {
					await tx.insert(assetTypes).values(
						orgAssetTypeTemplates.map((template, index) => ({
							id: generateId(),
							operationId: id,
							name: template.name,
							profile: template.profile,
							icon: template.icon,
							// Renumbered densely from the ordered read, so the Operation starts
							// from a clean 0..n-1 whatever gaps the source catalog carries.
							position: index,
						})),
					)
				}

				// The source read is ordered, and `position`
				// travels with the snapshot like any other field. That also settles the
				// non-determinism this copy had: two Operations created from the same
				// Organization used to be able to inherit different orders.
				const orgPoiTypeTemplates = await tx
					.select()
					.from(poiTypeTemplates)
					.where(eq(poiTypeTemplates.organizationId, input.owningOrganizationId))
					.orderBy(
						asc(poiTypeTemplates.position),
						asc(poiTypeTemplates.createdAt),
						asc(poiTypeTemplates.id),
					)
				if (orgPoiTypeTemplates.length > 0) {
					await tx.insert(poiTypes).values(
						orgPoiTypeTemplates.map((template, index) => ({
							id: generateId(),
							operationId: id,
							name: template.name,
							icon: template.icon,
							color: template.color,
							// Carry the danger default into the Operation copy.
							dangerous: template.dangerous,
							// Renumbered densely from the ordered read rather than copied
							// verbatim, so the Operation starts from a clean 0..n-1 whatever
							// gaps the source catalog happens to carry.
							position: index,
						})),
					)
				}

				// Ordered source read, and `position` travels
				// with the snapshot like any other field (as for the POI and Moyen catalogs).
				const orgZoneTypeTemplates = await tx
					.select()
					.from(zoneTypeTemplates)
					.where(eq(zoneTypeTemplates.organizationId, input.owningOrganizationId))
					.orderBy(
						asc(zoneTypeTemplates.position),
						asc(zoneTypeTemplates.createdAt),
						asc(zoneTypeTemplates.id),
					)
				if (orgZoneTypeTemplates.length > 0) {
					await tx.insert(zoneTypes).values(
						orgZoneTypeTemplates.map((template, index) => ({
							id: generateId(),
							operationId: id,
							name: template.name,
							strokeColor: template.strokeColor,
							strokeStyle: template.strokeStyle,
							strokeWidth: template.strokeWidth,
							fillColor: template.fillColor,
							// Carry the default kind into the Operation copy.
							defaultKind: template.defaultKind,
							// Renumbered densely from the ordered read, so the Operation starts
							// from a clean 0..n-1 whatever gaps the source catalog carries.
							position: index,
						})),
					)
				}

				// The Calque de référence catalog joins this same
				// Template→copy pattern, fourth free catalog alongside the three
				// above: ordered source read, `position` travels with the snapshot,
				// renumbered densely on copy, same `.length` guard for an empty
				// catalog. Deliberately in the same transaction as the rest of this
				// copy step — no separate
				// mapLayer.create call anywhere else creates an Operation's first copy.
				const orgMapLayerTemplates = await tx
					.select()
					.from(mapLayerTemplates)
					.where(eq(mapLayerTemplates.organizationId, input.owningOrganizationId))
					.orderBy(
						asc(mapLayerTemplates.position),
						asc(mapLayerTemplates.createdAt),
						asc(mapLayerTemplates.id),
					)
				if (orgMapLayerTemplates.length > 0) {
					await tx.insert(mapLayers).values(
						orgMapLayerTemplates.map((template, index) => ({
							id: generateId(),
							operationId: id,
							name: template.name,
							sourceLabel: template.sourceLabel,
							urlTemplate: template.urlTemplate,
							legendUrl: template.legendUrl,
							attribution: template.attribution,
							defaultOpacity: template.defaultOpacity,
							// Renumbered densely from the ordered read, so the Operation
							// starts from a clean 0..n-1 whatever gaps the source catalog
							// carries.
							position: index,
						})),
					)
				}

				return toOperationOutput(row)
			})
		}),

	// The read-scoping floor: `owningOrganizationId` used to be taken on
	// faith (any logged-in caller could pass any Organization's id), and
	// omitting it returned every Operation on the instance, cross-Organization.
	// Given an id, the caller must hold an Organization Role there (any role);
	// omitted, the scope is deduced from the caller's own Operation
	// memberships instead of dropping the filter — "list mine" without a
	// second, differently-shaped endpoint. Instance Manager's own cross-
	// instance view is a separate, already-gated surface
	// (instance-admin.ts's `listOperations`), not this procedure widened.
	list: protectedProcedure
		.input(operationListInputSchema)
		.output(z.array(operationSchema.merge(operationStatsSchema)))
		.query(async ({ ctx, input }) => {
			if (input.owningOrganizationId) {
				await requireOrgRole(ctx.session, input.owningOrganizationId, ['ADMIN', 'EDITOR', 'MEMBER'])
				const rows = await queryOperationList(input)
				return attachOperationStats(rows.map(toOperationOutput))
			}

			const memberships = await db
				.select({ operationId: operationMembers.operationId })
				.from(operationMembers)
				.where(eq(operationMembers.userId, ctx.session.user.id))
			if (memberships.length === 0) return []

			const rows = await db
				.select()
				.from(operations)
				.where(
					inArray(
						operations.id,
						memberships.map((membership) => membership.operationId),
					),
				)
				.orderBy(desc(operations.createdAt))
				.limit(input.limit)
			return attachOperationStats(rows.map(toOperationOutput))
		}),

	get: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(operationSchema.nullable())
		.query(async ({ ctx, input }) => {
			const [row] = await db.select().from(operations).where(eq(operations.id, input.id))
			if (!row) return null
			await requireOperationMembership(ctx.session, row.id)
			return toOperationOutput(row)
		}),

	// The Diffusions target picker needs the participating Organizations
	// list — deliberately not folded into `get` (`attachOperationStats` also
	// computes asset/member counts nobody but `list`'s cards need; `get` is
	// called far more broadly than just this one new caller, code review
	// caught that merging stats into it would tax every other caller for
	// data only this one uses).
	organizations: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(z.array(operationOrganizationSummarySchema))
		.query(async ({ ctx, input }) => {
			const [operation] = await db.select().from(operations).where(eq(operations.id, input.id))
			if (!operation) return []
			await requireOperationMembership(ctx.session, operation.id)

			const rows = await db
				.select({
					id: organizations.id,
					name: organizations.name,
					tag: organizations.tag,
					logoUrl: organizations.logoUrl,
				})
				.from(operationOrganizations)
				.innerJoin(organizations, eq(organizations.id, operationOrganizations.organizationId))
				.where(eq(operationOrganizations.operationId, input.id))
			return rows.map((org) => ({ ...org, isOwner: org.id === operation.owningOrganizationId }))
		}),

	update: protectedProcedure
		.input(updateOperationInputSchema)
		.output(operationSchema)
		.mutation(async ({ ctx, input }) => {
			const existing = await requireOperationAdmin(ctx.session, input.id)

			const { id, perimeter, ...changes } = input
			// Éditable tant que l'Opération n'est pas
			// CLOSED. Only guards the Périmètre itself: every other field `update`
			// already accepts on a CLOSED Operation (e.g. status) stays unaffected.
			if (perimeter !== undefined && existing.status === 'CLOSED') {
				throw new TRPCError({
					code: 'BAD_REQUEST',
					message: 'Cannot modify the Périmètre of a closed Operation',
				})
			}
			await assertBlockAllowsStatus(existing.owningOrganizationId, changes.status)
			const stamps = lifecycleStamps(existing, changes.status)
			// Refuses a trial reopening; planned end (activatedAt + 24 h) at first opening.
			const plannedEndAt = await trialPlannedEndForUpdate(
				existing,
				changes.status,
				stamps.activatedAt,
			)
			await db
				.update(operations)
				.set({
					...changes,
					...perimeterColumns(perimeter),
					...lifecycleColumns(stamps, plannedEndAt),
				})
				.where(eq(operations.id, id))

			if (changes.status === 'CLOSED' && existing.status !== 'CLOSED') {
				await afterOperationClosed(id, ctx.session.user.id) // Tournées, Sorties en solo
			}

			// After the write, never before (a rejected call above must leave no trace).
			logOperationUpdateJournal({
				operationId: id,
				actorId: ctx.session.user.id,
				existing,
				changes,
				perimeter,
			})

			const [row] = await db.select().from(operations).where(eq(operations.id, id))
			if (!row) throw new TRPCError({ code: 'NOT_FOUND' })
			return toOperationOutput(row)
		}),

	// Read by the closure window, for the Admin who may close.
	closeWarnings: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(operationCloseWarningsSchema)
		.query(async ({ ctx, input }) => {
			await requireOperationAdmin(ctx.session, input.id)
			return operationCloseWarnings(input.id)
		}),

	delete: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			await requireOperationAdmin(ctx.session, input.id)
			await db.transaction((tx) => deleteOperation(tx, input.id))
		}),

	// Logs a `system` Journal entry the first time a User's client
	// enters this Operation's live workspace in a given session: App PC's
	// operation-detail-page.tsx on mount, App Terrain once a field User is
	// resolved into an active Assignment. Deliberately NOT raw authentication
	// (`source` distinguishes the two client kinds) — a login has no Operation
	// context to attach a Journal entry to, this does. ORGANIZATION-scoped
	// (the default for this event type): visible only within the acting
	// User's own Organization, not an operation-wide fact like an Asset/POI
	// change. The server, not the client, keeps it to one line per login
	// session (`workspace-entry.ts`).
	enterWorkspace: protectedProcedure
		.input(z.object({ operationId: z.string().uuid(), source: z.enum(['pc', 'field']) }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const [member] = await db
				.select()
				.from(operationMembers)
				.where(
					and(
						eq(operationMembers.operationId, input.operationId),
						eq(operationMembers.userId, ctx.session.user.id),
					),
				)
			if (!member) throw new TRPCError({ code: 'FORBIDDEN' })

			await recordWorkspaceEntry({
				operationId: input.operationId,
				userId: ctx.session.user.id,
				userName: ctx.session.user.name,
				source: input.source,
				session: ctx.session.session,
			})
		}),
})
