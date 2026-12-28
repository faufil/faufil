import { pool } from './db'

// `compress_chunk`/`decompress_chunk` each take an AccessExclusiveLock on
// the target chunk. `asset_position_history.operation_id` is a FK to `operations`
// (no cascade, but its check still reads every chunk), and `operation_id`
// isn't the hypertable's partition column (`captured_at` is) — so *any*
// `DELETE FROM operations`, anywhere in the suite, for an Operation entirely unrelated to this test, has to lock every chunk
// to check for matching rows, this one included. Racing that against
// compress/decompress here deadlocked CI (40P01) — the actual conflict, read from
// the server log of the failed run, was `compress_chunk` vs a concurrent test
// file's ordinary `delete from "operations" where "operations"."id" = $1`
// teardown, not another writer of this table (there isn't one). Wrapping the
// compress/decompress call in a transaction that first takes a SHARE ROW
// EXCLUSIVE lock on `operations` makes lock-acquisition order deterministic
// across every concurrent test file: a racing DELETE now queues behind this
// transaction instead of racing it for the chunk lock. Needs a dedicated client
// (not `pool.query`, which may hand successive calls different connections) so
// BEGIN/LOCK/…/COMMIT run on the same session.
export async function runChunkOpBehindOperationsBarrier(
	sql: string,
	params: unknown[],
): Promise<void> {
	const client = await pool.connect()
	try {
		await client.query('BEGIN')
		await client.query('LOCK TABLE operations IN SHARE ROW EXCLUSIVE MODE')
		await client.query(sql, params)
		await client.query('COMMIT')
	} catch (error) {
		await client.query('ROLLBACK').catch(() => {})
		throw error
	} finally {
		client.release()
	}
}
