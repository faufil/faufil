// The retention sweep's part for the people of Messages, Alertes and Sorties
// en solo. Runs inside the sweep's transaction, one Operation at a time.
import {
	alerts,
	and,
	db,
	eq,
	inArray,
	isNotNull,
	messageReads,
	messages,
	or,
	soloOutings,
	sql,
} from '@faufil/db'

import { removeNamesFromJournal } from './history-retention-names'
import { catchUpTemporaryAssetNames } from './history-retention-temporary-assets'

export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

// Every name and e-mail of a person linked to the Operation: members, Affectations, authors
// of Journal entries and of Messages, people of Alertes and Sorties en solo. Read before any
// column is emptied, or the names would be lost.
export async function loadOperationPeopleNames(
	tx: Transaction,
	operationId: string,
): Promise<string[]> {
	const result = await tx.execute<{ name: string | null; email: string | null }>(sql`
		select u.name, u.email from users u where u.id in (
			select user_id from operation_members where operation_id = ${operationId}
			union select user_id from assignments where operation_id = ${operationId}
			union select author_id from log_entries where operation_id = ${operationId}
			union select author_id from messages where operation_id = ${operationId}
			union select unnest(array[user_id, acknowledged_by, closed_by]) from alerts
				where operation_id = ${operationId}
			union select unnest(array[user_id, started_by, ended_by]) from solo_outings
				where operation_id = ${operationId}
		)`)
	return result.rows.flatMap((row) => [row.name ?? '', row.email ?? ''])
}

// The direction and the author's Moyen were read live from `author_id` (message-author-joins.ts):
// they are copied before it goes, with the same rules, and before `assignments.user_id` goes.
// A Message of an already deleted account gets `false`, which is how it reads today.
async function snapshotMessageAuthors(tx: Transaction, operationId: string): Promise<void> {
	await tx.execute(sql`
		update messages m set
			author_was_descending = coalesce((
				select om.role in ('ADMIN', 'EDITOR') from operation_members om
				where om.user_id = m.author_id and om.operation_id = m.operation_id
			), false),
			author_asset_id = (
				select a.asset_id from assignments a
				where a.user_id = m.author_id and a.operation_id = m.operation_id
					and a.started_at <= coalesce(m.written_at, m.created_at)
					and (a.ended_at is null or a.ended_at > coalesce(m.written_at, m.created_at))
				limit 1
			)
		where m.operation_id = ${operationId} and m.author_was_descending is null`)
}

// Must run before `assignments.user_id` is emptied. Cause, times and position of an Alerte
// or a Sortie stay: only the people go.
export async function anonymizeOperationPeople(
	tx: Transaction,
	operationId: string,
): Promise<void> {
	await snapshotMessageAuthors(tx, operationId)
	await tx
		.update(messages)
		.set({ authorId: null })
		.where(and(eq(messages.operationId, operationId), isNotNull(messages.authorId)))
	await tx
		.delete(messageReads)
		.where(
			inArray(
				messageReads.messageId,
				tx.select({ id: messages.id }).from(messages).where(eq(messages.operationId, operationId)),
			),
		)
	await tx
		.update(alerts)
		.set({ userId: null, acknowledgedBy: null, closedBy: null })
		.where(
			and(
				eq(alerts.operationId, operationId),
				or(isNotNull(alerts.userId), isNotNull(alerts.acknowledgedBy), isNotNull(alerts.closedBy)),
			),
		)
	await tx
		.update(soloOutings)
		.set({ userId: null, startedBy: null, endedBy: null })
		.where(
			and(
				eq(soloOutings.operationId, operationId),
				or(
					isNotNull(soloOutings.userId),
					isNotNull(soloOutings.startedBy),
					isNotNull(soloOutings.endedBy),
				),
			),
		)
}

// An Operation anonymized before the sweep covered Messages, Alertes and Sorties en solo
// still has people here: the next sweep takes it again.
export async function loadOperationsWithPeopleLeft(): Promise<string[]> {
	const result = await db.execute<{ id: string }>(sql`
		select o.id from operations o where o.history_anonymized_at is not null and (
			exists (select 1 from messages m where m.operation_id = o.id
				and (m.author_id is not null or exists (select 1 from message_reads r where r.message_id = m.id)))
			or exists (select 1 from alerts a where a.operation_id = o.id
				and (a.user_id is not null or a.acknowledged_by is not null or a.closed_by is not null))
			or exists (select 1 from solo_outings s where s.operation_id = o.id
				and (s.user_id is not null or s.started_by is not null or s.ended_by is not null))
		)`)
	return result.rows.map((row) => row.id)
}

// An Operation anonymized before Messages, Alertes and Sorties en solo were part of
// the sweep. Only those parts run again: the rest of its History is already anonymous, and
// a name already gone from the Affectations can no longer be looked for in the Journal.
export async function catchUpOperationPeople(): Promise<number> {
	const operationIds = await loadOperationsWithPeopleLeft()
	for (const operationId of operationIds) {
		await db.transaction((tx) => withPeopleRemoved(tx, operationId, async () => {}))
	}
	return operationIds.length
}

// Names read first, Message authors copied before the Affectations lose theirs (`body` empties
// them), and the Journal cleaned last, after the temporary Moyens' rename `body` also runs.
export async function withPeopleRemoved(
	tx: Transaction,
	operationId: string,
	body: () => Promise<void>,
): Promise<void> {
	const names = await loadOperationPeopleNames(tx, operationId)
	await anonymizeOperationPeople(tx, operationId)
	await body()
	await removeNamesFromJournal(tx, operationId, names)
}

export interface CatchUps {
	caughtUp: number // `catchUpTemporaryAssetNames`
	peopleCaughtUp: number // `catchUpOperationPeople`
}

// The sweep's catch-ups for Operations anonymized before it covered everything.
export async function catchUpAnonymized(): Promise<CatchUps> {
	return {
		caughtUp: await catchUpTemporaryAssetNames(),
		peopleCaughtUp: await catchUpOperationPeople(),
	}
}
