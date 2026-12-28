// Platform audit sink — the write path. This is
// the single helper every sensitive Instance Manager action calls to record
// itself into `instance_audit_log`, shared so the raw-frame drill-down,
// account moderation and IM grant/revoke all trace consistently
// rather than each inventing its own logging.
//
// Append-only by construction: this insert is the ONLY write path, and there is
// deliberately no update or delete counterpart anywhere — an accountability
// register is immutable, same spirit as the Journal.
//
// Unlike `logSystemEvent`, a failed write is NOT swallowed: an audit sink
// that silently drops records is a compliance gap, so the error propagates and
// the calling action decides whether it can proceed without its trail.
import { db, instanceAuditLog } from '@faufil/db'
import { generateId } from '@faufil/domain'

import { resolveCallOrigin } from './trpc'
import type { CallOrigin } from './trpc-context'

export interface InstanceAuditEventInput {
	// The Instance Manager who performed the action. Recorded as a bare id (the
	// column carries no foreign key) so the entry survives the actor's account
	// being hard-deleted — see the `instance_audit_log` table comment.
	actorUserId: string
	// Open, code-level action set (e.g. `tracker.rawFrames.viewed`) — a new code
	// is a new constant at the call site, never a schema migration.
	action: string
	// Optional subject of the action (e.g. the account moderated). Plain strings,
	// no foreign key, captured at write time — the target may later be deleted.
	targetType?: string | null
	targetId?: string | null
	description: string
	// Free-form per action code (e.g. the consultation window of a drill-down).
	metadata?: Record<string, unknown> | null
	// Where the call came from (`ctx.origin`). Written into
	// `metadata.origin` below, so an auditor can tell an agent (`mcp`) read of
	// nominative data apart from a human one. No schema migration: `metadata` is
	// already free-form per action. Optional; an unspecified origin resolves to the
	// safe non-`mcp` default, never silently to `mcp`.
	origin?: CallOrigin
}

// The audit metadata as actually written: the caller's free-form fields
// plus a first-class `origin`. Pure, so the origin-stamping is unit-testable
// without a DB round-trip; `origin` sits after the spread so it always wins over
// a stray `origin` key a caller might have put in its own metadata.
export function buildAuditMetadata(input: InstanceAuditEventInput): Record<string, unknown> {
	return { ...(input.metadata ?? {}), origin: resolveCallOrigin(input.origin) }
}

// The transaction handle drizzle passes to `db.transaction(async (tx) => …)` —
// same extraction as `temporary-asset.ts`'s `DbTransaction`. An optional second
// parameter here (defaulting to the module-level `db`) lets a caller that needs
// its write and its audit trail to commit-or-rollback together (the position purge is
// the first: TRUNCATE-then-audit must never leave one without the other) pass its
// own `tx` in, without every other call site having to know this parameter exists.
type DbOrTransaction = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0]

export async function logInstanceAuditEvent(
	input: InstanceAuditEventInput,
	dbOrTx: DbOrTransaction = db,
): Promise<void> {
	await dbOrTx.insert(instanceAuditLog).values({
		id: generateId(),
		actorUserId: input.actorUserId,
		action: input.action,
		targetType: input.targetType ?? null,
		targetId: input.targetId ?? null,
		description: input.description,
		metadata: buildAuditMetadata(input),
	})
}
