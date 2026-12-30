// The push stays categorical; on receipt the phone asks, with the person's
// session, what to write in the notification. Answered only to a recipient of that very event
// (`resolveRecipients`, the push's own audience) who is still a member of the Operation. Any
// other caller gets the error an unknown entry gets: the answer says nothing about the entry.
import { and, db, eq, logEntries, operationMembers } from '@faufil/db'
import type { LogEntryEventCode, NotificationContent } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import {
	type ContentEntry,
	alertContent,
	arrivalContent,
	assetContent,
	destinationContent,
	messageContent,
	readerPosition,
	statusContent,
} from './notification-content-parts'
import { resolveRecipients } from './resolve-recipients'

type Here = Awaited<ReturnType<typeof readerPosition>>
type Reader = (
	entry: ContentEntry,
	here: Here,
	userId: string,
) => Promise<NotificationContent | null>

const READERS: Partial<Record<LogEntryEventCode, Reader>> = {
	ALERT_RAISED: alertContent,
	ALERT_ESCALATED: alertContent,
	ALERT_ACKNOWLEDGED: alertContent,
	ALERT_CLOSED: alertContent,
	MESSAGE_SENT: messageContent,
	POI_ASSIGNMENT_CREATED: destinationContent,
	POI_ASSIGNMENT_UNASSIGNED: destinationContent,
	POI_ASSIGNMENT_ARRIVED: arrivalContent,
	ASSET_STATUS_CHANGED: statusContent,
	ASSIGNMENT_CHANGED: assetContent,
	ASSET_TEAM_CHANGED: assetContent,
	TOUR_UPDATED: assetContent,
}

const notFound = () => new TRPCError({ code: 'NOT_FOUND' })

async function isMember(operationId: string, userId: string): Promise<boolean> {
	const [row] = await db
		.select({ id: operationMembers.id })
		.from(operationMembers)
		.where(and(eq(operationMembers.operationId, operationId), eq(operationMembers.userId, userId)))
	return row !== undefined
}

export async function readNotificationContent(
	logEntryId: string,
	userId: string,
): Promise<NotificationContent> {
	const [entry] = await db.select().from(logEntries).where(eq(logEntries.id, logEntryId))
	const reader = entry?.code ? READERS[entry.code] : undefined
	if (!entry?.code || !reader || entry.kind !== 'system') throw notFound()
	if (!(await isMember(entry.operationId, userId))) throw notFound()
	const recipients = await resolveRecipients({
		id: entry.id,
		operationId: entry.operationId,
		authorId: entry.authorId,
		code: entry.code,
		level: entry.level ?? '',
		targetType: entry.targetType,
		targetId: entry.targetId,
		// The entry does not keep who detected an arrival; the crew is its audience either way.
		notifyAuthor: entry.code === 'POI_ASSIGNMENT_ARRIVED',
	})
	if (!recipients.includes(userId)) throw notFound()
	const content = await reader(
		{ ...entry, code: entry.code },
		await readerPosition(entry.operationId, userId),
		userId,
	)
	if (!content) throw notFound()
	return content
}
