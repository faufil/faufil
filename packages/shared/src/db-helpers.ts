import { and, or } from '@faufil/db'
import type { SQL } from '@faufil/db'
import { TRPCError } from '@trpc/server'

// The idiom repeated across `routers/`: `const [row] = await db.insert(…)`
// (or a follow-up `db.select()`), then `if (!row) throw new TRPCError({ code:
// 'INTERNAL_SERVER_ERROR' })`. A missing row here — after a write we just made, or a
// select keyed on a value we just generated ourselves — means our own SQL is wrong,
// not a client error (a genuinely absent/forbidden row is a different TRPCError code,
// NOT_FOUND/FORBIDDEN/BAD_REQUEST, and stays hand-written at its own call site rather
// than routed through this guard).
export function requireRow<T>(row: T | undefined | null): T {
	if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' })
	return row
}

// Runs an insert whose `.returning()` is expected to yield exactly the row just
// written, and unwraps it — replacing a plain `db.insert(table).values(…)` followed
// by a second, redundant `db.select()` by id. Call as
// `insertReturning(db.insert(table).values(…).returning())`. Safe for a plain
// insert or an `.onConflictDoUpdate()` upsert (position.setManualPosition's own
// precedent) — both always affect exactly one row. NOT for an
// `.onConflictDoNothing()` insert: on a losing race its `.returning()` legitimately
// comes back empty, which isn't our own bug — that case still needs its own
// explicit fallback `db.select()`, guarded with `requireRow` instead of this helper.
export async function insertReturning<T>(returning: Promise<T[]>): Promise<T> {
	const [row] = await returning
	return requireRow(row)
}

// Same contract as insertReturning, for an update-by-key whose `.returning()` is
// expected to yield the one row the WHERE clause matched — replacing an
// `db.update(table).set(…).where(…)` followed by a redundant re-select. Call as
// `updateReturning(db.update(table).set(…).where(…).returning())`.
export async function updateReturning<T>(returning: Promise<T[]>): Promise<T> {
	const [row] = await returning
	return requireRow(row)
}

// The check every foreign-entity-id input was missing: a well-formed id
// that either doesn't exist or belongs to a *different* Operation must fail as a
// business error before it ever reaches a write, not as a cross-Operation mixup
// (asset.assign onto a Moyen from another Operation) or an uncaught FK violation
// (poi.create with an unknown poiTypeId used to 500). Call as
// `requireEntityInOperation(db.select().from(table).where(eq(table.id, id)), operationId)`.
export async function requireEntityInOperation<T extends { operationId: string }>(
	rowsPromise: Promise<Array<T>>,
	operationId: string,
): Promise<T> {
	const [row] = await rowsPromise
	if (!row || row.operationId !== operationId) {
		throw new TRPCError({ code: 'NOT_FOUND' })
	}
	return row
}

function firstElement<T>(rows: T[]): T | undefined {
	return rows.at(-1)
}

// The trailing "is there another page" step shared by every keyset-paginated list
// procedure (position.listRaw, instanceAdmin.listTrackerFrames/listAuditLog): a full
// page (exactly `limit` rows) means there might be more, so the last row seeds the
// next cursor; a short page is the end. Generic over the cursor's own shape (`{
// capturedAt, id }`, `{ createdAt, id }`, …) via `toCursor`, so this is safe to share
// even across procedures whose cursor fields differ.
export function buildNextCursor<Row, Cursor>(
	rows: Row[],
	limit: number,
	toCursor: (lastRow: Row) => Cursor,
): Cursor | null {
	const last = firstElement(rows)
	return rows.length === limit && last ? toCursor(last) : null
}

// Descending keyset predicate for `ORDER BY primary DESC, id DESC` pagination:
// strictly older on the primary comparison, or tied there and strictly smaller on
// id. Takes the three comparisons already built (`lt(column, cursorValue)` /
// `eq(column, cursorValue)`, or a raw `sql` fragment), rather than the raw
// columns/values, so this stays independent of any drizzle-orm column type (see
// the "one instance" comment on packages/db/src/index.ts's re-export — a `Column`
// type named from a second, separately-resolved `drizzle-orm` install would be
// structurally incompatible) AND lets each caller keep full control of its own
// comparison precision. Shared by position.listRaw/instanceAdmin.listTrackerFrames
// (a plain JS `Date` compared directly against a `timestamp` column) and
// instanceAdmin.listAuditLog (a raw `::timestamptz` text comparison — see that
// procedure's own comment on why it can't round-trip through a `Date` without
// losing the microsecond precision pagination there depends on).
export function keysetPage(primaryLt: SQL, primaryEq: SQL, idLt: SQL): SQL {
	// `and`/`or` only return `undefined` when given zero arguments — both calls
	// below always pass at least one, so the result is always a real `SQL`.
	return or(primaryLt, and(primaryEq, idLt)) as SQL
}
