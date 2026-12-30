// Who the Coordination can reach by radio only: the server heard nothing from her by internet
// for 5 minutes, and one of her records reached it through a beacon less than 30 minutes ago.
import {
	and,
	db,
	eq,
	gte,
	inArray,
	logEntries,
	max,
	positions,
	smsRelayedRecords,
} from '@faufil/db'

export const INTERNET_QUIET_MS = 5 * 60_000
export const BEACON_RECENT_MS = 30 * 60_000
// A reading held offline for longer than this is not looked for: it keeps the positions
// query on recent chunks.
const HELD_READING_MS = 24 * 60 * 60_000

const latest = (a: Date | undefined, b: Date | null) => (b && (!a || b > a) ? b : a)

/**
 * The last time each person reached the server by internet in the Opération, from `since`:
 * a position her phone sent, or its heartbeat. A record a teammate deposited is not hers.
 */
export async function lastInternetContacts(
	operationId: string,
	userIds: readonly string[],
	since: Date,
): Promise<Map<string, Date>> {
	const contacts = new Map<string, Date>()
	if (userIds.length === 0) return contacts
	const sent = await db
		.select({ userId: positions.userId, at: max(positions.receivedAt) })
		.from(positions)
		.where(
			and(
				eq(positions.operationId, operationId),
				inArray(positions.userId, [...userIds]),
				gte(positions.receivedAt, since),
				gte(positions.capturedAt, new Date(since.getTime() - HELD_READING_MS)),
			),
		)
		.groupBy(positions.userId)
	const beats = await db
		.select({ userId: logEntries.authorId, at: max(logEntries.createdAt) })
		.from(logEntries)
		.where(
			and(
				eq(logEntries.operationId, operationId),
				eq(logEntries.code, 'FIELD_DEVICE_HEARTBEAT'),
				inArray(logEntries.authorId, [...userIds]),
				gte(logEntries.createdAt, since),
			),
		)
		.groupBy(logEntries.authorId)
	for (const { userId, at } of [...sent, ...beats]) {
		if (!userId) continue
		const last = latest(contacts.get(userId), at)
		if (last) contacts.set(userId, last)
	}
	return contacts
}

export async function radioReachable(
	operationId: string,
	userIds: readonly string[],
	now = new Date(),
): Promise<Set<string>> {
	if (userIds.length === 0) return new Set()
	const heard = await db
		.selectDistinct({ userId: smsRelayedRecords.authorUserId })
		.from(smsRelayedRecords)
		.where(
			and(
				eq(smsRelayedRecords.operationId, operationId),
				eq(smsRelayedRecords.channel, 'beacon'),
				inArray(smsRelayedRecords.authorUserId, [...userIds]),
				gte(smsRelayedRecords.receivedAt, new Date(now.getTime() - BEACON_RECENT_MS)),
			),
		)
	const online = await lastInternetContacts(
		operationId,
		userIds,
		new Date(now.getTime() - INTERNET_QUIET_MS),
	)
	return new Set(heard.flatMap(({ userId }) => (userId && !online.has(userId) ? [userId] : [])))
}
