// The "Adoption par Organisation" encart of the instance admin
// Vue d'ensemble, and the "Annuaire des Organisations" full list behind "Tout voir".
// Same thin split as the rest of the instance admin: `deriveOrganizationHealth`
// is the one pure function the health rules live in ("écrites une fois dans une fonction
// pure testée unitairement règle par règle" — see instance-organization-adoption.test.ts),
// `listOrganizationAdoption` wires it to real data, and `instanceAdmin.listOrganizationAdoption`
// (routers/instance-admin.ts) is the thin `requireInstanceManager` gate on top.
import {
	and,
	assetPositions,
	assets,
	authMembers,
	count,
	db,
	eq,
	gte,
	isNotNull,
	isNull,
	logEntries,
	max,
	operations,
	organizations,
} from '@faufil/db'
import {
	type OrganizationHealth,
	type OrganizationHealthState,
	STALE_AFTER_MS,
	organizationAdoptionSortSchema,
	organizationHealthSchema,
	organizationHealthStateSchema,
	organizationTierSchema,
	storageLimitFor,
} from '@faufil/domain'
import { z } from 'zod'

import { isLiveOrganization } from './live-organization'
import { storageBytesByOrganization } from './storage-usage-rows'

// Named constants, same "product reading, not an operational
// setting" precedent as instance-attention-signals.ts's own thresholds.
const NEVER_USED_AFTER_DAYS = 14
const DORMANT_AFTER_DAYS = 30
const MOSTLY_SILENT_ASSET_RATIO = 0.5

export interface OrganizationHealthInput {
	hasAnyOperation: boolean
	createdAt: Date
	hasActiveOperation: boolean
	// Only meaningful when `hasActiveOperation` is true; `totalAssets` may
	// legitimately be 0 (an ACTIVE Operation with no Asset yet placed).
	freshAssets: number
	totalAssets: number
	lastActivityAt: Date | null
}

// The first rule that applies wins. Written once, tested rule by
// rule (instance-organization-adoption.test.ts) rather than inlined as a
// `switch` in the frontend, per the issue's own explicit instruction.
export function deriveOrganizationHealth(
	input: OrganizationHealthInput,
	now: Date = new Date(),
): { health: OrganizationHealth; state: OrganizationHealthState } {
	if (!input.hasAnyOperation) {
		const daysSinceCreation = (now.getTime() - input.createdAt.getTime()) / (24 * 60 * 60 * 1000)
		if (daysSinceCreation >= NEVER_USED_AFTER_DAYS) {
			return { health: 'bad', state: 'neverUsed' }
		}
		return { health: 'warn', state: 'incompleteStart' }
	}

	if (input.hasActiveOperation) {
		// A ratio is only meaningful with at least one Asset — an ACTIVE Operation
		// that hasn't placed any yet isn't "mostly silent", there's simply nothing
		// to be silent about (falls through to rule 4).
		if (
			input.totalAssets > 0 &&
			input.freshAssets / input.totalAssets < MOSTLY_SILENT_ASSET_RATIO
		) {
			return { health: 'warn', state: 'mostlySilentAssets' }
		}
		return { health: 'ok', state: 'activeInProgress' }
	}

	const daysSinceActivity = input.lastActivityAt
		? (now.getTime() - input.lastActivityAt.getTime()) / (24 * 60 * 60 * 1000)
		: Number.POSITIVE_INFINITY
	if (daysSinceActivity >= DORMANT_AFTER_DAYS) {
		return { health: 'warn', state: 'dormant' }
	}
	if (daysSinceActivity < 1) {
		return { health: 'ok', state: 'activeDaily' }
	}
	return { health: 'ok', state: 'activeOccasional' }
}

export const instanceOrganizationAdoptionInputSchema = z.object({
	sort: organizationAdoptionSortSchema.default('risk'),
	limit: z.number().int().positive().optional(),
})

export const instanceOrganizationAdoptionRowSchema = z.object({
	id: z.string(),
	name: z.string(),
	tag: z.string(), // Shown under the name and matched by the « Nom ou tag » search
	tier: organizationTierSchema,
	memberCount: z.number(),
	operationCount: z.number(),
	freshAssets: z.number(),
	totalAssets: z.number(),
	lastActivityAt: z.date().nullable(),
	health: organizationHealthSchema,
	state: organizationHealthStateSchema,
	// The space it uses (the same calculation as its Consommation page) and its limit,
	// null = no limit.
	storageBytes: z.number(),
	storageLimitBytes: z.number().nullable(),
})
export type InstanceOrganizationAdoptionRow = z.infer<typeof instanceOrganizationAdoptionRowSchema>

const HEALTH_SORT_WEIGHT: Record<OrganizationHealth, number> = { bad: 0, warn: 1, ok: 2 }

export async function listOrganizationAdoption(
	input: z.infer<typeof instanceOrganizationAdoptionInputSchema>,
): Promise<Array<InstanceOrganizationAdoptionRow>> {
	const orgRows = await db
		.select({
			id: organizations.id,
			name: organizations.name,
			tag: organizations.tag,
			tier: organizations.tier,
			betterAuthOrganizationId: organizations.betterAuthOrganizationId,
			createdAt: organizations.createdAt,
		})
		.from(organizations)
		.where(isLiveOrganization)

	if (orgRows.length === 0) return []

	// Every aggregate below is grouped directly in SQL, never by collecting this
	// instance's full set of ids into a JS array and `inArray`-ing it against
	// another table: an instance can carry far more Organizations/Operations
	// than fit in a single query's bind-parameter budget (Postgres caps a
	// prepared statement at 65535 params — a real ceiling this exact shared
	// dev/test database has already crossed from years of accumulated fixture
	// Organizations), and a plain GROUP BY has no such
	// limit regardless of table size.

	// Members: active Better Auth membership, grouped by the Organization's own
	// Better Auth id — same join precedent as instance-organizations.ts's own
	// member query, just aggregated here instead of listed.
	const memberRows = await db
		.select({ organizationId: authMembers.organizationId, total: count() })
		.from(authMembers)
		.where(eq(authMembers.membershipStatus, 'ACTIVE'))
		.groupBy(authMembers.organizationId)
	const memberCountByBetterAuthOrgId = new Map(
		memberRows.map((row) => [row.organizationId, row.total]),
	)

	// Operations this Organization *owns* — "Opérations possédées, tous
	// statuts", the same ownership scope the Organization's
	// detail record settled on.
	const operationCountRows = await db
		.select({ organizationId: operations.owningOrganizationId, total: count() })
		.from(operations)
		.where(isNotNull(operations.owningOrganizationId))
		.groupBy(operations.owningOrganizationId)
	const operationCountByOrg = new Map(
		operationCountRows
			.filter(
				(row): row is { organizationId: string; total: number } => row.organizationId !== null,
			)
			.map((row) => [row.organizationId, row.total]),
	)

	const activeOperationOrgRows = await db
		.selectDistinct({ organizationId: operations.owningOrganizationId })
		.from(operations)
		.where(and(isNotNull(operations.owningOrganizationId), eq(operations.status, 'ACTIVE')))
	const hasActiveOperationByOrg = new Set(
		activeOperationOrgRows
			.map((row) => row.organizationId)
			.filter((id): id is string => id !== null),
	)

	// "Dernière activité" — the exact same definition `lastActivityAtByOperationId`
	// (instance-operations.ts) computes — `max(log_entries.createdAt)` —
	// aggregated one level higher (by the owning Organization instead of by
	// Operation) so it stays a single grouped query rather than calling that
	// function with every owned Operation id on the instance (the same
	// bind-parameter ceiling as above). Never a second definition of "dernière
	// activité": `max(log_entries.createdAt)` is the only one.
	const lastActivityRows = await db
		.select({
			organizationId: operations.owningOrganizationId,
			lastActivityAt: max(logEntries.createdAt),
		})
		.from(operations)
		.innerJoin(logEntries, eq(logEntries.operationId, operations.id))
		.where(isNotNull(operations.owningOrganizationId))
		.groupBy(operations.owningOrganizationId)
	const lastActivityByOrg = new Map(
		lastActivityRows
			.filter(
				(row): row is { organizationId: string; lastActivityAt: Date } =>
					row.organizationId !== null && row.lastActivityAt !== null,
			)
			.map((row) => [row.organizationId, row.lastActivityAt]),
	)

	// "Moyens frais" — an Organization's own non-archived Assets engaged in one
	// of ITS ACTIVE Operations (whichever Organization owns that Operation: an
	// invited Organization's Assets on a shared Operation count against the
	// invited Organization, not the owner). Freshness reuses the exact same
	// `STALE_AFTER_MS` threshold `getInstanceStats` reads (instance-stats.ts) —
	// never a second definition of "fresh".
	const freshSince = new Date(Date.now() - STALE_AFTER_MS)
	const totalAssetRows = await db
		.select({ organizationId: assets.organizationId, total: count() })
		.from(assets)
		.innerJoin(
			operations,
			and(eq(operations.id, assets.operationId), eq(operations.status, 'ACTIVE')),
		)
		.where(isNull(assets.archivedAt))
		.groupBy(assets.organizationId)
	const totalAssetsByOrg = new Map(totalAssetRows.map((row) => [row.organizationId, row.total]))

	const freshAssetRows = await db
		.select({ organizationId: assets.organizationId, total: count() })
		.from(assetPositions)
		.innerJoin(assets, eq(assets.id, assetPositions.assetId))
		.innerJoin(
			operations,
			and(eq(operations.id, assets.operationId), eq(operations.status, 'ACTIVE')),
		)
		.where(and(isNull(assets.archivedAt), gte(assetPositions.lastCapturedAt, freshSince)))
		.groupBy(assets.organizationId)
	const freshAssetsByOrg = new Map(freshAssetRows.map((row) => [row.organizationId, row.total]))

	const storageByOrg = await storageBytesByOrganization(db)

	const now = new Date()
	const rows: Array<InstanceOrganizationAdoptionRow> = orgRows.map((org) => {
		const operationCount = operationCountByOrg.get(org.id) ?? 0
		const totalAssets = totalAssetsByOrg.get(org.id) ?? 0
		const freshAssets = freshAssetsByOrg.get(org.id) ?? 0
		const lastActivityAt = lastActivityByOrg.get(org.id) ?? null
		const { health, state } = deriveOrganizationHealth(
			{
				hasAnyOperation: operationCount > 0,
				createdAt: org.createdAt,
				hasActiveOperation: hasActiveOperationByOrg.has(org.id),
				freshAssets,
				totalAssets,
				lastActivityAt,
			},
			now,
		)
		return {
			id: org.id,
			name: org.name,
			tag: org.tag,
			tier: org.tier,
			memberCount:
				(org.betterAuthOrganizationId &&
					memberCountByBetterAuthOrgId.get(org.betterAuthOrganizationId)) ||
				0,
			operationCount,
			freshAssets,
			totalAssets,
			lastActivityAt,
			health,
			state,
			storageBytes: storageByOrg.get(org.id) ?? 0,
			storageLimitBytes: storageLimitFor(org.tier),
		}
	})

	rows.sort((a, b) => {
		switch (input.sort) {
			case 'name':
				return a.name.localeCompare(b.name)
			case 'storage':
				return b.storageBytes - a.storageBytes || a.name.localeCompare(b.name)
			case 'activity':
				return (b.lastActivityAt?.getTime() ?? 0) - (a.lastActivityAt?.getTime() ?? 0)
			default: {
				const weightDiff = HEALTH_SORT_WEIGHT[a.health] - HEALTH_SORT_WEIGHT[b.health]
				if (weightDiff !== 0) return weightDiff
				// Within the same health tier: oldest last activity first
				// ("à couleur égale, la dernière activité la plus ancienne
				// d'abord"), `null` ("jamais") sorting as the oldest of all.
				return (a.lastActivityAt?.getTime() ?? 0) - (b.lastActivityAt?.getTime() ?? 0)
			}
		}
	})

	return input.limit ? rows.slice(0, input.limit) : rows
}
