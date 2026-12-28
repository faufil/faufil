import { pool } from './db'
import { warmAssetPositionHistoryChunks } from './warm-asset-position-history-chunk'
import { warmPositionsChunks } from './warm-positions-chunk'

// Single vitest `globalSetup` entry point for both TimescaleDB hypertables this
// database carries (`positions`, and `asset_position_history`). Each of
// the two files above exposes its own `setup()` too, for when it is the only one
// running (e.g. a future third package that only touches one of the two tables) —
// but here, both warm functions share the single `pool` singleton exported by
// `./db`, and `pool.end()` can only be called once per process. Two separate
// `globalSetup` array entries each closing it in their own `finally` would make the
// second one always fail on an already-closed pool (silently, since both catch and
// warn rather than throw) — this file exists specifically so that never happens.
export async function setup(): Promise<void> {
	try {
		await warmPositionsChunks()
		await warmAssetPositionHistoryChunks()
	} catch (error) {
		// Never blocks the suite: a database that isn't migrated yet should surface
		// the affected test's own error, not an opaque setup failure.
		console.warn('[chunk warm-up] skipped:', (error as Error).message)
	} finally {
		await pool.end().catch(() => {})
	}
}
