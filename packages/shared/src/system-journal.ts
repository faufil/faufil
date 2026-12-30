import { db, eq, logEntries, users } from '@faufil/db'
import {
	type AlertCause,
	type LogEntryEventCode,
	type LogEntryLevel,
	type LogEntryTargetType,
	type LogEntryVisibility,
	generateId,
} from '@faufil/domain'

import { runInBackground } from './background-task'
import { withAuthorImage } from './profile-image'
import { emitPushSource } from './push/push-source'
import { realtimeEventBus } from './realtime-events'
import { originOfRecord } from './record-origin-read'
import { systemEventValues } from './system-journal-row'

// The columns of a Journal entry for `logEntry.list` and the realtime event below.
export const logEntrySelectColumns = {
	id: logEntries.id,
	operationId: logEntries.operationId,
	authorId: users.id,
	kind: logEntries.kind,
	content: logEntries.content,
	visibility: logEntries.visibility,
	targetType: logEntries.targetType,
	targetId: logEntries.targetId,
	targetLabel: logEntries.targetLabel,
	code: logEntries.code,
	level: logEntries.level,
	createdAt: logEntries.createdAt,
	occurredAt: logEntries.occurredAt,
	relayedRecordId: logEntries.relayedRecordId, // Read as `origin` (record-origin-read.ts)
	authorName: users.name,
	authorImage: users.image, // Served through `withAuthorImage`, never raw
}

// The shared emission seam for `kind: 'system'` entries,
// called explicitly at each mutation call site (asset/poi/zone/assignment/
// poiAssignment/message/broadcast/upstreamMessage/operationInvitation/session-
// start) rather than a generic mutation-wrapping interceptor: target
// resolution, code, description, level, and visibility aren't inferable from
// a mutation generically, so each call site stays explicit and readable —
// mirrors `notifyPoiAssignment` (packages/shared/src/notifications.ts).
//
// Runs after the primary mutation's own write, not inside its transaction —
// unlike `notifyPoiAssignment` (a synchronous, non-throwing `EventEmitter.emit`
// call), this helper does real I/O (`db.insert`) that can fail: a failure is reported
// (`runInBackground`), never propagated to fail the action it records.
//
// Deliberately not `await`ed at any call site: a Journal write is
// incidental to the mutation it records, and awaiting it would add a DB
// round-trip to every mutation's latency. Tests asserting on `logEntry.list`
// right after a mutation use `waitFor` (`router.integration.test.ts`) instead.
// Call sites don't normally pass `level`: it's derived from `code`
// via the centralized `LOG_EVENT_CODE_LEVEL` table, so every code carries
// exactly one severity and can't drift call-site to call-site.
//
// `level` is the one deliberate, documented exception: a
// message's severity also depends on its `urgent` flag, which isn't knowable
// from `code` alone — the message router bumps `LOG_EVENT_CODE_LEVEL`'s base
// rung by one when passing this. No other call site sets it.
export interface LogSystemEventInput {
	operationId: string
	// Null for an event detected from a Tracker reading (no crew
	// member to attribute it to), the nullable author anonymization leaves.
	actorId: string | null
	code: LogEntryEventCode
	description: string
	visibility: LogEntryVisibility
	targetType?: LogEntryTargetType
	targetId?: string
	targetLabel?: string
	level?: LogEntryLevel
	// `ASSET_STATUS_CHANGED` only: the resulting Asset Status's stable
	// `code`, structured alongside `description`'s free text so a later reconstruction
	// (Pause intervals, position-sync.ts) doesn't have to parse a human-readable string
	// that's already built two different ways across call sites.
	newStatusCode?: string
	// A detected arrival is a fact: the push reaches its author too. Never stored.
	notifyAuthor?: boolean
	// The Alerte an `ALERT_*` entry stands for (the entry targets its Moyen). Never
	// stored: only the push reads it, to tell the right person their SOS was lifted.
	alertId?: string
	alertCause?: AlertCause // The family of its notification. Never stored either.
	// A destination the server gave on leaving the previous point: its own sound. Never stored.
	autoAdvance?: boolean
	occurredAt?: Date | null // Only when it happened before now
	relayedRecordId?: string // The deposited record it records, for its Origine
}

export async function logSystemEvent(input: LogSystemEventInput): Promise<void> {
	const ids = { operationId: input.operationId }
	await runInBackground('journal.write-system-event', ids, () => writeSystemEvent(input))
}

// « Exports de masse » — the same write, but a failure throws.
export async function writeSystemEvent(input: LogSystemEventInput): Promise<void> {
	const id = generateId()
	await db.insert(logEntries).values(systemEventValues(id, input))
	await announceSystemEvent(input, id)
}

// The realtime and push side of a written entry (`insertSystemEventTx` too).
export async function announceSystemEvent(input: LogSystemEventInput, id: string): Promise<void> {
	const [row] = await db
		.select(logEntrySelectColumns)
		.from(logEntries)
		.innerJoin(users, eq(users.id, logEntries.authorId))
		.where(eq(logEntries.id, id))
	if (row) {
		const origin = await originOfRecord(row.relayedRecordId) // No query over internet
		realtimeEventBus.emit('event', { type: 'logEntry.created', ...withAuthorImage(row), origin })
	}
	emitPushSource({ ...input, id }) // Author or not, unlike the join above
}
