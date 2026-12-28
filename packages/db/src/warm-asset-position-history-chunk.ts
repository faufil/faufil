import { generateId } from '@faufil/domain'
import { eq } from 'drizzle-orm'

import { type DbConnection, mainConnection } from './db-connection'
import { LATE_REPORT_CAPTURED_AT } from './late-report-captured-at'
import {
	assetPositionHistory,
	assetStatusDefinitions,
	assetTypes,
	assets,
	authOrganizations,
	operations,
	organizations,
} from './schema'

// `asset_position_history` becomes a second TimescaleDB hypertable on this database, exactly
// the same lock-convoy risk `warm-positions-chunk.ts` already documents and fixes for `positions`
// (see that file for the full mechanism: chunk creation takes a ShareRowExclusiveLock on every
// FK-referenced table — `assets`/`operations` here — and the Postgres lock queue is FIFO, so one
// INSERT racing a chunk into existence stalls every unrelated test behind it). Its 1-day
// `chunk_time_interval` (vs. 7 days) moves the boundary more often, but the risk window is bounded
// by one test run's duration either way.
//
// Same shape as `warmPositionsChunks`, kept apart on purpose: different FK sets and intervals.
const MARGIN_MS = 15 * 60 * 1000

function targetInstants(now = new Date()): Date[] {
	const around = [new Date(now.getTime() - MARGIN_MS), now, new Date(now.getTime() + MARGIN_MS)]
	return [...around, LATE_REPORT_CAPTURED_AT]
}

async function instantsMissingAChunk(pool: DbConnection['pool'], instants: Date[]) {
	const missing: Date[] = []
	for (const instant of instants) {
		const { rows } = await pool.query<{ count: number }>(
			`SELECT COUNT(*)::int AS count
			   FROM timescaledb_information.chunks
			  WHERE hypertable_name = 'asset_position_history'
			    AND range_start <= $1::timestamptz
			    AND range_end   >  $1::timestamptz`,
			[instant.toISOString()],
		)
		if (rows[0].count === 0) missing.push(instant)
	}
	return missing
}

/**
 * Creates, serially, the `asset_position_history` TimescaleDB chunks the test suite
 * is about to touch (around `now`, plus `LATE_REPORT_CAPTURED_AT`). Idempotent and cheap:
 * on a reused dev database the chunks already exist, so this is four COUNTs and a return.
 * Otherwise it seeds the minimal FK chain (organization → operation → asset type/status →
 * asset), inserts one history row per missing window, then deletes everything — chunk
 * creation survives the deletion of the rows that triggered it, which is the whole point.
 */
export async function warmAssetPositionHistoryChunks(
	now = new Date(),
	{ db, pool } = mainConnection,
) {
	const missing = await instantsMissingAChunk(pool, targetInstants(now))
	if (missing.length === 0) return []

	const suffix = crypto.randomUUID()
	const authOrganizationId = `history-chunk-warmup-${suffix}`
	const organizationId = generateId()
	const operationId = generateId()
	const statusId = generateId()
	const assetTypeId = generateId()
	const assetId = generateId()

	await db.insert(authOrganizations).values({
		id: authOrganizationId,
		name: 'chunk warm-up',
		slug: authOrganizationId,
		createdAt: new Date(),
	})
	await db.insert(organizations).values({
		id: organizationId,
		betterAuthOrganizationId: authOrganizationId,
		name: 'chunk warm-up',
		tag: `HWARMUP-${suffix}`,
	})
	await db.insert(operations).values({
		id: operationId,
		name: 'chunk warm-up',
		owningOrganizationId: organizationId,
		type: 'REAL',
	})
	await db
		.insert(assetStatusDefinitions)
		.values({ id: statusId, operationId, label: 'chunk warm-up', color: '#000000' })
	await db.insert(assetTypes).values({
		id: assetTypeId,
		operationId,
		name: 'chunk warm-up',
		profile: 'vehicle',
		icon: 'Car',
	})
	await db.insert(assets).values({
		id: assetId,
		operationId,
		organizationId,
		name: 'chunk warm-up',
		assetTypeId,
		statusId,
	})

	try {
		// One row per missing window — this INSERT is what triggers the chunk
		// creation (and its ShareRowExclusiveLock), here without any concurrency.
		await db.insert(assetPositionHistory).values(
			missing.map((capturedAt) => ({
				id: generateId(),
				assetId,
				operationId,
				lat: 0,
				lon: 0,
				capturedAt,
				computedAt: capturedAt,
			})),
		)
	} finally {
		// History first (no cascade), then the cascading rows. The chunk itself stays.
		await db.delete(assetPositionHistory).where(eq(assetPositionHistory.assetId, assetId))
		await db.delete(operations).where(eq(operations.id, operationId))
		await db.delete(authOrganizations).where(eq(authOrganizations.id, authOrganizationId))
	}

	return missing
}

if (require.main === module) {
	warmAssetPositionHistoryChunks()
		.then(async (created) => {
			await mainConnection.pool.end()
			console.log(
				created.length === 0
					? 'asset_position_history chunks already present — nothing to warm.'
					: `Warmed ${created.length} asset_position_history chunk window(s): ${created
							.map((d) => d.toISOString())
							.join(', ')}`,
			)
			process.exit(0)
		})
		.catch(async (error) => {
			await mainConnection.pool.end().catch(() => {})
			console.error(error)
			process.exit(1)
		})
}
