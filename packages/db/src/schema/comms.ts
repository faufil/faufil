// Message/Journal domain: field↔PC messaging and the operational log (barrel: `schema.ts`).
// `broadcasts`, `broadcast_reads` and the former Chat d'équipe table were folded into `messages`.

import { sql } from 'drizzle-orm'
import {
	type AnyPgColumn,
	boolean,
	doublePrecision,
	index,
	jsonb,
	pgTable,
	text,
	timestamp,
	uniqueIndex,
	uuid,
} from 'drizzle-orm/pg-core'

import type {
	LogEntryEventCode,
	LogEntryTargetType,
	MessageLocation,
	MessageMention,
} from '@faufil/domain'

import { users } from '../auth-schema'
import { assets } from './asset'
import {
	logEntryKindEnum,
	logEntryLevelEnum,
	logEntryVisibilityEnum,
	messageTargetTypeEnum,
} from './enums'
import { operations, organizations, teams } from './organization'

// Journal — manual, human-authored operational log, deliberately distinct
// from History's automatic record (§2.7). Immutable: no `updatedAt` column, and
// no update/delete mutations in log-entry.ts's router. It is also deliberately
// left out of the History anonymization pipeline.
// Extended with a `kind` discriminant so automatic system
// events share the same table/router/immutability guarantee instead of a
// second `operation_events` table.
export const logEntries = pgTable(
	'log_entries',
	{
		id: uuid('id').primaryKey(),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		// For `manual`, the human who wrote the narrative; for `system`, the User
		// whose action triggered the event — the same "acting User" concept either
		// way, not two different fields.
		// Nullable + SET NULL (was NOT NULL + cascade, which deleted a
		// User's whole Journal trail, `manual` narratives included). One shared column
		// for both kinds, so the two retention regimes are told apart by `authorLabel`
		// below rather than by two separate FKs.
		authorId: text('author_id').references(() => users.id, { onDelete: 'set null' }),
		// Snapshot of the author's display name, taken at write time and
		// populated for `manual` entries **only**. We keep a
		// deliberate human narrative nominative indefinitely, and once the `users` row is
		// gone nothing else carries the name — same reasoning as `targetLabel` below, and
		// the same no-FK snapshot shape. `system` entries stay NULL here: their `authorId`
		// going NULL *is* their anonymization (decision 3).
		authorLabel: text('author_label'),
		kind: logEntryKindEnum('kind').notNull(),
		// Free narrative for `manual`; the human-readable description of the event
		// for `system` — one column, not a separate `description` field.
		content: text('content').notNull(),
		visibility: logEntryVisibilityEnum('visibility').notNull(),
		// `system`-only, nullable. No foreign key on `targetId` — deliberately: a
		// foreign key would cascade/block-delete this entry when its target is
		// later hard-deleted (the default for every row), exactly backwards for an audit
		// trail whose value often *is* recording that something was deleted.
		// `targetLabel` is captured redundantly at write time (the target's
		// display name at that moment) since a live join can't survive the
		// target's deletion. `targetType`/`code` are plain text rather than a
		// pgEnum — this is an open, code-level set that grows by adding a new
		// constant + call site, not a schema migration each time.
		targetType: text('target_type').$type<LogEntryTargetType>(),
		targetId: uuid('target_id'),
		targetLabel: text('target_label'),
		code: text('code').$type<LogEntryEventCode>(),
		level: logEntryLevelEnum('level'),
		// `ASSET_STATUS_CHANGED`-only, nullable elsewhere. The resulting
		// Asset Status's stable `code` (e.g. `unavailable`): `content` renders the
		// customizable `label`, built two different ways (`asset.ts`'s `update` falls back to
		// `code` when `label` is null, `setMyStatus` doesn't). This is what lets ingestion
		// (position-sync.ts) rebuild an Asset's Pause intervals.
		newStatusCode: text('new_status_code'),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		// When it happened, set only when earlier than the arrival
		// (a message held offline: its `written_at`). Null on every older row.
		occurredAt: timestamp('occurred_at', { withTimezone: true }),
		relayedRecordId: uuid('relayed_record_id'), // Its Origine, as `messages` below
	},
	// The table grows by one row per `FIELD_DEVICE_HEARTBEAT` beat per device.
	// The Operation's Journal (list, export) sorts and filters on
	// `coalesce(occurred_at, created_at)`, the Instance Journal on `created_at`.
	(table) => [
		index('log_entries_operation_created_idx').on(table.operationId, table.createdAt),
		index('log_entries_operation_occurred_idx').on(
			table.operationId,
			sql`coalesce(${table.occurredAt}, ${table.createdAt})`,
		),
		// `resolveAssetPauseIntervals` (position.ts) runs `WHERE target_type =
		// 'asset' AND target_id = ? AND code = 'ASSET_STATUS_CHANGED' ORDER BY
		// created_at` on **every native position batch** to reconstruct an Asset's Pause
		// intervals; `import-batch.ts` and `instance-journal.ts` share the same
		// `(target_type, target_id)` equality shape. `created_at` trails so the ORDER BY
		// above is satisfied by the same index — `code`'s own selectivity isn't worth a
		// 4th column since a single target's row count is already small once
		// `target_id` narrows it.
		index('log_entries_target_type_target_id_created_at_idx').on(
			table.targetType,
			table.targetId,
			table.createdAt,
		),
	],
)

// Collapses the three parallel messaging systems (Chat d'équipe,
// Broadcast, Upstream Message) into one. The name is reused, but this is a
// different table from the one it replaces: dropped and recreated (migration
// 0065 + this one), not altered in place — there is no data migration
// (decision 9, the Journal already carries the full text/author of every
// former message, insert-only and immutable).
export const messages = pgTable(
	'messages',
	{
		id: uuid('id').primaryKey(),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		targetType: messageTargetTypeEnum('target_type').notNull(),
		// Application-enforced per `targetType`, like `operationMembers.organizationId`
		// — exactly one of the three is set, except for `operation`
		// where all three stay null.
		targetOrganizationId: uuid('target_organization_id').references(() => organizations.id, {
			onDelete: 'cascade',
		}),
		targetTeamId: uuid('target_team_id').references(() => teams.id, { onDelete: 'cascade' }),
		targetAssetId: uuid('target_asset_id').references(() => assets.id, { onDelete: 'cascade' }),
		// A Message stays in the fil other readers see; only the
		// author's identity goes.
		authorId: text('author_id').references(() => users.id, { onDelete: 'set null' }),
		// The author's reference Organization at send time, like the former
		// `broadcasts.senderOrganizationId` — independent of `targetOrganizationId`
		// (only ever set when `targetType === 'organization'`).
		authorOrganizationId: uuid('author_organization_id')
			.notNull()
			.references(() => organizations.id, { onDelete: 'cascade' }),
		urgent: boolean('urgent').notNull().default(false),
		// Self-reference — the citation carries the *context*, the target
		// carries the *audience*; the two never influence each
		// other. SET NULL, not cascade: an old thread outliving a since-deleted
		// quoted message stays readable, just without its context.
		replyToMessageId: uuid('reply_to_message_id').references((): AnyPgColumn => messages.id, {
			onDelete: 'set null',
		}),
		text: text('text').notNull(),
		// Where the message was written, the location SDK's cached reading
		// (`capturedAt` is its own time; the offline outbox can hold a message for
		// hours). Both null for a PC message, an older outbox entry, or one written in
		// Pause (§5, enforced server-side). Never inserted into `positions`: a snapshot on
		// the message, not a Tracker reading (it would pollute the Trace).
		lat: doublePrecision('lat'),
		lon: doublePrecision('lon'),
		capturedAt: timestamp('captured_at', { withTimezone: true }),
		// Arrival on the server: a fil reads `where operation_id = ? order by created_at`.
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		writtenAt: timestamp('written_at', { withTimezone: true }), // `resolveWrittenAt`
		// The place joined (frozen at writing) and the `@` mentions of Moyens.
		location: jsonb('location').$type<MessageLocation>(),
		mentions: jsonb('mentions').$type<MessageMention[]>().notNull().default([]),
		// Filled by the retention sweep just before it empties `authorId`:
		// the direction and the author's Moyen were read live from the author, so they are
		// kept here. Null on every Message the sweep has not touched.
		authorWasDescending: boolean('author_was_descending'),
		authorAssetId: uuid('author_asset_id').references(() => assets.id, { onDelete: 'set null' }),
		// The deposited record it came from (`sms_relayed_records`), null over internet. No FK:
		// that table points back here, and both go with their Operation.
		relayedRecordId: uuid('relayed_record_id'),
	},
	(table) => [index('messages_operation_created_idx').on(table.operationId, table.createdAt)],
)

// Systematic per-recipient read receipt, descending messages
// only — one row per person, the PC's own display aggregates it by Moyen.
// Same insert-only, unique-per-(message, user) shape as the former
// `broadcast_reads`.
export const messageReads = pgTable(
	'message_reads',
	{
		id: uuid('id').primaryKey(),
		messageId: uuid('message_id')
			.notNull()
			.references(() => messages.id, { onDelete: 'cascade' }),
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		readAt: timestamp('read_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [uniqueIndex('message_reads_message_user_uidx').on(table.messageId, table.userId)],
)
