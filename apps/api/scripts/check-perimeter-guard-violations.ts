// operationPerimeterSchema (@faufil/domain) gained two anti-error
// guards (PERIMETER_MAX_SPAN_DEGREES / PERIMETER_MIN_SPAN_DEGREES) after Périmètres
// were already being stored. There is no DB CHECK constraint mirroring them (the
// contract lives in the zod schema, checked at write time by operation.update only),
// so an already-stored row outside the new bounds is not touched by the migration —
// it just becomes un-re-savable as-is the next time someone edits that Operation's
// Périmètre. This is a read-only report:
// run it once after deploying the guard to know how many existing rows are affected,
// and to name them for follow-up (Organization notified, Périmètre re-drawn by an
// Admin) rather than have the block surface silently on someone's next edit.
//
//   pnpm --filter @faufil/api check:perimeter-guard-violations
//
// In prod, via the running pod's env/secrets/DB (no new network surface), same shape
// as the other standalone scripts in this dir (purge-device-debug-logs.ts):
//   kubectl exec deploy/api -n navis -- pnpm --filter @faufil/api check:perimeter-guard-violations

import { db, isNotNull, operations, pool } from '@faufil/db'
import {
	PERIMETER_MAX_SPAN_DEGREES,
	PERIMETER_MIN_SPAN_DEGREES,
	getPerimeterSpanDegrees,
} from '@faufil/domain'

async function main(): Promise<void> {
	const rows = await db
		.select({
			id: operations.id,
			name: operations.name,
			west: operations.perimeterWest,
			south: operations.perimeterSouth,
			east: operations.perimeterEast,
			north: operations.perimeterNorth,
		})
		.from(operations)
		.where(isNotNull(operations.perimeterWest))

	const violations = rows.flatMap((row) => {
		// perimeterWest not null implies the other three are set too — they always
		// travel together (see operationPerimeterSchema).
		if (row.west === null || row.south === null || row.east === null || row.north === null) {
			return []
		}
		const { lonSpanDegrees, latSpanDegrees } = getPerimeterSpanDegrees({
			west: row.west,
			south: row.south,
			east: row.east,
			north: row.north,
		})
		const tooLarge =
			lonSpanDegrees > PERIMETER_MAX_SPAN_DEGREES || latSpanDegrees > PERIMETER_MAX_SPAN_DEGREES
		const tooSmall =
			lonSpanDegrees < PERIMETER_MIN_SPAN_DEGREES || latSpanDegrees < PERIMETER_MIN_SPAN_DEGREES
		if (!tooLarge && !tooSmall) return []
		return [
			{
				id: row.id,
				name: row.name,
				lonSpanDegrees,
				latSpanDegrees,
				reason: tooLarge ? 'too large' : 'too small',
			},
		]
	})

	if (violations.length === 0) {
		console.log('[check:perimeter-guard-violations] no existing Périmètre violates the new guard')
		return
	}

	console.log(
		`[check:perimeter-guard-violations] ${violations.length} existing Périmètre(s) would now be rejected:`,
	)
	for (const v of violations) {
		console.log(
			`  - ${v.id} (${v.name}): lon span ${v.lonSpanDegrees.toFixed(4)}°, lat span ${v.latSpanDegrees.toFixed(4)}° — ${v.reason}`,
		)
	}
}

main()
	.then(() => pool.end())
	.then(() => process.exit(0))
	.catch(async (error) => {
		console.error('[check:perimeter-guard-violations] failed', error)
		await pool.end()
		process.exit(1)
	})
