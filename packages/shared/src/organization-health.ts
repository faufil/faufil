// The state of an Organization: the ordered rules, and the per-Organization
// aggregates they read. The Organisations list computes them for every Organization at once,
// the fiche for one, so both always show the same state.
import {
	type SQL,
	and,
	assetPositions,
	assets,
	count,
	db,
	eq,
	gte,
	isNotNull,
	isNull,
	logEntries,
	max,
	operations,
} from '@faufil/db'
import {
	FRESH_ASSETS_HEALTHY_RATIO,
	type OrganizationHealth,
	type OrganizationHealthState,
	STALE_AFTER_MS,
} from '@faufil/domain'

// Named constants, same "product reading, not an operational setting" precedent as
// instance-attention-signals.ts's own thresholds.
const NEVER_USED_AFTER_DAYS = 14
const DORMANT_AFTER_DAYS = 30
const DAY_MS = 24 * 60 * 60 * 1000

export interface OrganizationHealthInput {
	hasAnyOperation: boolean
	createdAt: Date
	hasActiveOperation: boolean
	// Only meaningful when `hasActiveOperation` is true; `totalAssets` may legitimately be 0
	// (an ACTIVE Operation with no Asset yet placed).
	freshAssets: number
	totalAssets: number
	lastActivityAt: Date | null
}

// The first rule that applies wins. Written once and tested rule by rule
// (instance-organization-adoption.test.ts), never inlined in the frontend.
export function deriveOrganizationHealth(
	input: OrganizationHealthInput,
	now: Date = new Date(),
): { health: OrganizationHealth; state: OrganizationHealthState } {
	if (!input.hasAnyOperation) {
		const daysSinceCreation = (now.getTime() - input.createdAt.getTime()) / DAY_MS
		if (daysSinceCreation >= NEVER_USED_AFTER_DAYS) return { health: 'bad', state: 'neverUsed' }
		return { health: 'warn', state: 'incompleteStart' }
	}

	if (input.hasActiveOperation) {
		// A ratio is only meaningful with at least one Asset: an ACTIVE Operation that hasn't
		// placed any yet isn't "mostly silent", there is nothing to be silent about.
		if (
			input.totalAssets > 0 &&
			input.freshAssets / input.totalAssets < FRESH_ASSETS_HEALTHY_RATIO
		) {
			return { health: 'warn', state: 'mostlySilentAssets' }
		}
		return { health: 'ok', state: 'activeInProgress' }
	}

	const daysSinceActivity = input.lastActivityAt
		? (now.getTime() - input.lastActivityAt.getTime()) / DAY_MS
		: Number.POSITIVE_INFINITY
	if (daysSinceActivity >= DORMANT_AFTER_DAYS) return { health: 'warn', state: 'dormant' }
	if (daysSinceActivity < 1) return { health: 'ok', state: 'activeDaily' }
	return { health: 'ok', state: 'activeOccasional' }
}

export interface OrganizationHealthAggregates {
	operationCount: Map<string, number>
	hasActiveOperation: Set<string>
	lastActivityAt: Map<string, Date>
	totalAssets: Map<string, number>
	freshAssets: Map<string, number>
}

const byOrganization = <T>(rows: Array<{ organizationId: string | null; value: T | null }>) =>
	new Map(
		rows.flatMap((row) =>
			row.organizationId !== null && row.value !== null ? [[row.organizationId, row.value]] : [],
		),
	)

// Every aggregate is grouped directly in SQL, never by collecting the instance's ids into a JS
// array for an `inArray`: an instance can carry far more Organizations than fit in a query's
// bind-parameter budget (65535 in Postgres, already crossed by the shared dev database), and a
// plain GROUP BY has no such limit. `organizationId` narrows every query to one Organization.
export async function organizationHealthAggregates(
	organizationId?: string,
): Promise<OrganizationHealthAggregates> {
	const ownsOperation: SQL | undefined = organizationId
		? eq(operations.owningOrganizationId, organizationId)
		: isNotNull(operations.owningOrganizationId)
	const ownAssets = organizationId ? eq(assets.organizationId, organizationId) : undefined
	const activeOperation = and(
		eq(operations.id, assets.operationId),
		eq(operations.status, 'ACTIVE'),
	)
	// Freshness reuses the `STALE_AFTER_MS` threshold of the instance stats, never a second one.
	const freshSince = new Date(Date.now() - STALE_AFTER_MS)

	const [operationRows, activeRows, lastActivityRows, totalAssetRows, freshAssetRows] =
		await Promise.all([
			// Operations this Organization *owns*, all statuses: the fiche's own ownership scope.
			db
				.select({ organizationId: operations.owningOrganizationId, value: count() })
				.from(operations)
				.where(ownsOperation)
				.groupBy(operations.owningOrganizationId),
			db
				.selectDistinct({ organizationId: operations.owningOrganizationId })
				.from(operations)
				.where(and(ownsOperation, eq(operations.status, 'ACTIVE'))),
			// « Dernière activité »: `max(log_entries.createdAt)`, the only definition, one level
			// above the Operation's own.
			db
				.select({
					organizationId: operations.owningOrganizationId,
					value: max(logEntries.createdAt),
				})
				.from(operations)
				.innerJoin(logEntries, eq(logEntries.operationId, operations.id))
				.where(ownsOperation)
				.groupBy(operations.owningOrganizationId),
			// « Moyens frais »: an Organization's own non-archived Assets engaged in any ACTIVE
			// Operation, whoever owns it. An invited Organization's Assets count against it.
			db
				.select({ organizationId: assets.organizationId, value: count() })
				.from(assets)
				.innerJoin(operations, activeOperation)
				.where(and(isNull(assets.archivedAt), ownAssets))
				.groupBy(assets.organizationId),
			db
				.select({ organizationId: assets.organizationId, value: count() })
				.from(assetPositions)
				.innerJoin(assets, eq(assets.id, assetPositions.assetId))
				.innerJoin(operations, activeOperation)
				.where(
					and(isNull(assets.archivedAt), gte(assetPositions.lastCapturedAt, freshSince), ownAssets),
				)
				.groupBy(assets.organizationId),
		])

	return {
		operationCount: byOrganization(operationRows),
		hasActiveOperation: new Set(
			activeRows.flatMap((row) => (row.organizationId ? [row.organizationId] : [])),
		),
		lastActivityAt: byOrganization(lastActivityRows),
		totalAssets: byOrganization(totalAssetRows),
		freshAssets: byOrganization(freshAssetRows),
	}
}

// One Organization's figures and state, read from the aggregates.
export function organizationHealthOf(
	organization: { id: string; createdAt: Date },
	aggregates: OrganizationHealthAggregates,
	now: Date,
) {
	const operationCount = aggregates.operationCount.get(organization.id) ?? 0
	const totalAssets = aggregates.totalAssets.get(organization.id) ?? 0
	const freshAssets = aggregates.freshAssets.get(organization.id) ?? 0
	const lastActivityAt = aggregates.lastActivityAt.get(organization.id) ?? null
	const { health, state } = deriveOrganizationHealth(
		{
			hasAnyOperation: operationCount > 0,
			createdAt: organization.createdAt,
			hasActiveOperation: aggregates.hasActiveOperation.has(organization.id),
			freshAssets,
			totalAssets,
			lastActivityAt,
		},
		now,
	)
	return { operationCount, totalAssets, freshAssets, lastActivityAt, health, state }
}
