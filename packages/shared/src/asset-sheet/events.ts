import {
	type SQL,
	alerts,
	and,
	assignments,
	db,
	eq,
	inArray,
	isNotNull,
	isNull,
	logEntries,
	messages,
	operationMembers,
	poiAssignments,
	pointsOfInterest,
	soloOutings,
	sql,
	users,
} from '@faufil/db'
import {
	type AssetSheetCursor,
	type AssetSheetEvent,
	type AssetSheetEventKind,
	TRIP_GAP_MIN_DURATION_MS,
	TRIP_STOP_RADIUS_METERS,
	mergeAssetSheetPage,
} from '@faufil/domain'

import { resolveAssetPauseIntervals } from '../position-report'
import { buildVisibilityCondition, entryTime } from '../routers/log-entry'
import { isThreadVisibleToCaller } from '../routers/message-thread-access'
import {
	type StatusDefinition,
	journalStatus,
	loadStatusDefinitions,
	unassignedInJournal,
} from './status'

// The events of a Moyen, most recent first. One query per source,
// each sorted like the page (instant to the millisecond, then id in `COLLATE "C"`) and
// cut after the cursor in SQL: with `limit + 1` rows from each, the merge cuts exactly.

export const ASSET_EVENTS_PAGE_SIZE = 50

interface Scope {
	operationId: string
	assetId: string
	cursor?: AssetSheetCursor
	take: number
}

// What a `sql` template accepts: a column or a fragment.
type Column = Parameters<typeof sql>[1]

// The instant as the page compares it: microseconds are dropped, a cursor holds milliseconds.
function instant(column: Column): SQL<Date> {
	return sql<Date>`date_trunc('milliseconds', ${column})`
}

function eventId(prefix: string, key: Column): SQL {
	return sql`(${prefix}::text || ${key}::text) collate "C"`
}

function after(scope: Scope, at: SQL, id: SQL): SQL {
	if (!scope.cursor) return sql`true`
	return sql`(${at} < ${scope.cursor.at} or (${at} = ${scope.cursor.at} and ${id} < ${scope.cursor.id}))`
}

function pageOrder(at: SQL, id: SQL): SQL {
	return sql`${at} desc, ${id} desc`
}

const DISPATCH_STEPS = [
	{ code: 'DISPATCH_SENT', prefix: 'ds:', column: poiAssignments.startedAt },
	{ code: 'DISPATCH_SEEN', prefix: 'dv:', column: poiAssignments.acknowledgedAt },
	{ code: 'DISPATCH_ARRIVED', prefix: 'da:', column: poiAssignments.arrivedAt },
	{ code: 'DISPATCH_CANCELLED', prefix: 'dc:', column: poiAssignments.endedAt },
] as const

// Who did it: the Journal entry the step wrote on the Dépêche.
const DISPATCH_JOURNAL_CODES = {
	DISPATCH_SENT: 'POI_ASSIGNMENT_CREATED',
	DISPATCH_SEEN: 'POI_ASSIGNMENT_ACKNOWLEDGED',
	DISPATCH_ARRIVED: 'POI_ASSIGNMENT_ARRIVED',
	DISPATCH_CANCELLED: 'POI_ASSIGNMENT_UNASSIGNED',
} as const

async function dispatchStep(
	scope: Scope,
	step: (typeof DISPATCH_STEPS)[number],
): Promise<AssetSheetEvent[]> {
	const at = instant(step.column)
	const id = eventId(step.prefix, poiAssignments.id)
	const rows = await db
		.select({
			id: poiAssignments.id,
			at: at.mapWith(poiAssignments.startedAt),
			poiId: poiAssignments.poiId,
			poiName: pointsOfInterest.name,
			targetAssetId: poiAssignments.targetAssetId,
			targetAssetName: sql<
				string | null
			>`(select a.name from assets a where a.id = ${poiAssignments.targetAssetId})`,
		})
		.from(poiAssignments)
		.leftJoin(pointsOfInterest, eq(pointsOfInterest.id, poiAssignments.poiId))
		.where(
			and(
				eq(poiAssignments.operationId, scope.operationId),
				eq(poiAssignments.assetId, scope.assetId),
				isNotNull(step.column),
				step.code === 'DISPATCH_CANCELLED'
					? and(isNull(poiAssignments.arrivedAt), unassignedInJournal)
					: undefined,
				after(scope, at, id),
			),
		)
		.orderBy(pageOrder(at, id))
		.limit(scope.take)
	return rows.map((row) => ({
		id: `${step.prefix}${row.id}`,
		at: row.at,
		kind: 'dispatch',
		code: step.code,
		dispatchId: row.id,
		destination:
			row.poiId && row.poiName !== null
				? { kind: 'poi', id: row.poiId, name: row.poiName }
				: row.targetAssetId && row.targetAssetName !== null
					? { kind: 'asset', id: row.targetAssetId, name: row.targetAssetName }
					: null,
		actorName: null,
	}))
}

async function journalEvents(
	scope: Scope,
	codes: Array<'ASSET_STATUS_CHANGED' | 'ASSET_CREATED' | 'ASSET_TEAM_CHANGED'>,
	viewerOrganizationId: string | null,
	definitions: ReadonlyArray<StatusDefinition>,
): Promise<AssetSheetEvent[]> {
	const at = instant(entryTime)
	const id = eventId('j:', logEntries.id)
	const rows = await db
		.select({
			id: logEntries.id,
			at: at.mapWith(logEntries.createdAt),
			code: logEntries.code,
			newStatusCode: logEntries.newStatusCode,
			content: logEntries.content,
			targetLabel: logEntries.targetLabel,
			actorName: users.name,
		})
		.from(logEntries)
		.leftJoin(users, eq(users.id, logEntries.authorId))
		// The rule of `logEntry.list`: an `ORGANIZATION` entry follows its author's Organization.
		.leftJoin(
			operationMembers,
			and(
				eq(operationMembers.userId, logEntries.authorId),
				eq(operationMembers.operationId, logEntries.operationId),
			),
		)
		.where(
			and(
				eq(logEntries.operationId, scope.operationId),
				eq(logEntries.targetType, 'asset'),
				eq(logEntries.targetId, scope.assetId),
				inArray(logEntries.code, codes),
				buildVisibilityCondition(viewerOrganizationId),
				after(scope, at, id),
			),
		)
		.orderBy(pageOrder(at, id))
		.limit(scope.take)
	return rows.map((row): AssetSheetEvent => {
		const base = { id: `j:${row.id}`, at: row.at, actorName: row.actorName }
		if (row.code === 'ASSET_STATUS_CHANGED') {
			const status = journalStatus(row, definitions) ?? { statusId: null, code: null, label: null }
			return { ...base, kind: 'status', code: 'STATUS_CHANGED', status }
		}
		return {
			...base,
			kind: 'other',
			code: row.code === 'ASSET_CREATED' ? 'ASSET_CREATED' : 'ASSET_TEAM_CHANGED',
		}
	})
}

// Readings again after a gap of trip.ts: two consecutive readings at least
// TRIP_GAP_MIN_DURATION_MS and TRIP_STOP_RADIUS_METERS apart, outside a Pause.
async function resumedPositions(scope: Scope): Promise<AssetSheetEvent[]> {
	const pauses = await resolveAssetPauseIntervals(scope.assetId)
	const outsidePauses = pauses.map((pause) =>
		pause.end
			? sql`not (prev_at < ${pause.end} and captured_at > ${pause.start})`
			: sql`captured_at <= ${pause.start}`,
	)
	const at = instant(sql`captured_at`)
	const id = eventId('g:', sql`id`)
	const result = await db.execute<{ id: string; at_ms: number; lost_ms: number }>(sql`
		select id, extract(epoch from ${at}) * 1000 as at_ms,
			extract(epoch from date_trunc('milliseconds', prev_at)) * 1000 as lost_ms
		from (
			select id, captured_at, lat, lon,
				lag(captured_at) over w as prev_at, lag(lat) over w as prev_lat, lag(lon) over w as prev_lon
			from asset_position_history
			where operation_id = ${scope.operationId} and asset_id = ${scope.assetId}
				and ${scope.cursor ? sql`date_trunc('milliseconds', captured_at) <= ${scope.cursor.at}` : sql`true`}
			window w as (order by captured_at, id)
		) readings
		where prev_at is not null
			and captured_at - prev_at >= ${`${TRIP_GAP_MIN_DURATION_MS} milliseconds`}::interval
			and 6371000 * sqrt(power(radians(lat - prev_lat), 2)
				+ power(cos(radians((lat + prev_lat) / 2)) * radians(lon - prev_lon), 2)) >= ${TRIP_STOP_RADIUS_METERS}
			${outsidePauses.length > 0 ? sql`and ${sql.join(outsidePauses, sql` and `)}` : sql``}
			and ${after(scope, at, id)}
		order by ${pageOrder(at, id)}
		limit ${scope.take}
	`)
	return result.rows.map((row) => ({
		id: `g:${row.id}`,
		at: new Date(Number(row.at_ms)),
		kind: 'status',
		code: 'POSITIONS_RESUMED',
		lostAt: new Date(Number(row.lost_ms)),
	}))
}

// Only when the caller may read the Moyen's fil (`canReadMessage`). A message
// written offline sits at its writing.
async function messageEvents(scope: Scope, userId: string): Promise<AssetSheetEvent[]> {
	const thread = {
		targetType: 'asset' as const,
		targetOrganizationId: null,
		targetTeamId: null,
		targetAssetId: scope.assetId,
	}
	if (!(await isThreadVisibleToCaller(userId, scope.operationId, thread))) return []
	const at = instant(sql`coalesce(${messages.writtenAt}, ${messages.createdAt})`)
	const id = eventId('m:', messages.id)
	const rows = await db
		.select({
			id: messages.id,
			at: at.mapWith(messages.createdAt),
			authorName: users.name,
			text: messages.text,
			urgent: messages.urgent,
		})
		.from(messages)
		.leftJoin(users, eq(users.id, messages.authorId))
		.where(
			and(
				eq(messages.operationId, scope.operationId),
				eq(messages.targetType, 'asset'),
				eq(messages.targetAssetId, scope.assetId),
				after(scope, at, id),
			),
		)
		.orderBy(pageOrder(at, id))
		.limit(scope.take)
	return rows.map((row) => ({
		id: `m:${row.id}`,
		at: row.at,
		kind: 'message',
		code: 'MESSAGE',
		messageId: row.id,
		authorName: row.authorName,
		text: row.text,
		urgent: row.urgent,
	}))
}

// The arrivals of the same minute make one event, keyed by that minute.
async function crewArrivals(scope: Scope): Promise<AssetSheetEvent[]> {
	const minute = sql`date_trunc('minute', ${assignments.startedAt})`
	const at = sql`date_trunc('milliseconds', min(${assignments.startedAt}))`
	const id = sql`('ci:' || (extract(epoch from ${minute})::bigint)::text) collate "C"`
	const rows = await db
		.select({
			key: sql<string>`(extract(epoch from ${minute})::bigint)::text`,
			at: sql<Date>`${at}`.mapWith(assignments.startedAt),
			people: sql<Array<{ userId: string | null; name: string | null }>>`json_agg(
				json_build_object('userId', ${assignments.userId}, 'name', ${users.name})
				order by ${assignments.startedAt}, ${assignments.id})`,
		})
		.from(assignments)
		.leftJoin(users, eq(users.id, assignments.userId))
		.where(
			and(eq(assignments.operationId, scope.operationId), eq(assignments.assetId, scope.assetId)),
		)
		.groupBy(minute)
		.having(after(scope, at, id))
		.orderBy(pageOrder(at, id))
		.limit(scope.take)
	return rows.map((row) => ({
		id: `ci:${row.key}`,
		at: row.at,
		kind: 'crew',
		code: 'CREW_ARRIVED',
		people: row.people,
	}))
}

async function crewDepartures(scope: Scope): Promise<AssetSheetEvent[]> {
	const at = instant(assignments.endedAt)
	const id = eventId('co:', assignments.id)
	const rows = await db
		.select({
			id: assignments.id,
			at: at.mapWith(assignments.startedAt),
			userId: assignments.userId,
			name: users.name,
		})
		.from(assignments)
		.leftJoin(users, eq(users.id, assignments.userId))
		.where(
			and(
				eq(assignments.operationId, scope.operationId),
				eq(assignments.assetId, scope.assetId),
				isNotNull(assignments.endedAt),
				after(scope, at, id),
			),
		)
		.orderBy(pageOrder(at, id))
		.limit(scope.take)
	return rows.map((row) => ({
		id: `co:${row.id}`,
		at: row.at,
		kind: 'crew',
		code: 'CREW_LEFT',
		userId: row.userId,
		name: row.name,
	}))
}

async function alertEvents(
	scope: Scope,
	code: 'ALERT_RAISED' | 'ALERT_CLOSED',
): Promise<AssetSheetEvent[]> {
	const column = code === 'ALERT_RAISED' ? alerts.openedAt : alerts.closedAt
	const prefix = code === 'ALERT_RAISED' ? 'ao:' : 'ac:'
	const at = instant(column)
	const id = eventId(prefix, alerts.id)
	const rows = await db
		.select({
			id: alerts.id,
			at: at.mapWith(alerts.openedAt),
			cause: alerts.cause,
			personName: users.name,
		})
		.from(alerts)
		.leftJoin(users, eq(users.id, alerts.userId))
		.where(
			and(
				eq(alerts.operationId, scope.operationId),
				eq(alerts.assetId, scope.assetId),
				isNotNull(column),
				after(scope, at, id),
			),
		)
		.orderBy(pageOrder(at, id))
		.limit(scope.take)
	return rows.map((row) => ({
		id: `${prefix}${row.id}`,
		at: row.at,
		kind: 'other',
		code,
		alertId: row.id,
		cause: row.cause,
		personName: row.personName,
	}))
}

async function soloOutingEvents(
	scope: Scope,
	code: 'SOLO_OUTING_STARTED' | 'SOLO_OUTING_ENDED',
): Promise<AssetSheetEvent[]> {
	const column = code === 'SOLO_OUTING_STARTED' ? soloOutings.startedAt : soloOutings.endedAt
	const prefix = code === 'SOLO_OUTING_STARTED' ? 'ss:' : 'se:'
	const at = instant(column)
	const id = eventId(prefix, soloOutings.id)
	const rows = await db
		.select({ id: soloOutings.id, at: at.mapWith(soloOutings.startedAt), personName: users.name })
		.from(soloOutings)
		.leftJoin(users, eq(users.id, soloOutings.userId))
		.where(
			and(
				eq(soloOutings.operationId, scope.operationId),
				eq(soloOutings.assetId, scope.assetId),
				isNotNull(column),
				after(scope, at, id),
			),
		)
		.orderBy(pageOrder(at, id))
		.limit(scope.take)
	return rows.map((row) => ({
		id: `${prefix}${row.id}`,
		at: row.at,
		kind: 'other',
		code,
		soloOutingId: row.id,
		personName: row.personName,
	}))
}

// Fills `actorName` of the page's Dépêche steps from the Journal entry each wrote.
async function withDispatchActors(
	operationId: string,
	events: AssetSheetEvent[],
): Promise<AssetSheetEvent[]> {
	const ids = [
		...new Set(events.flatMap((event) => (event.kind === 'dispatch' ? [event.dispatchId] : []))),
	]
	if (ids.length === 0) return events
	const entries = await db
		.select({ targetId: logEntries.targetId, code: logEntries.code, name: users.name })
		.from(logEntries)
		.leftJoin(users, eq(users.id, logEntries.authorId))
		.where(
			and(
				eq(logEntries.operationId, operationId),
				eq(logEntries.targetType, 'poiAssignment'),
				inArray(logEntries.targetId, ids),
			),
		)
		.orderBy(logEntries.createdAt)
	const names = new Map<string, string | null>()
	for (const entry of entries) {
		const key = `${entry.targetId}:${entry.code}`
		if (!names.has(key)) names.set(key, entry.name)
	}
	return events.map((event) =>
		event.kind === 'dispatch'
			? {
					...event,
					actorName: names.get(`${event.dispatchId}:${DISPATCH_JOURNAL_CODES[event.code]}`) ?? null,
				}
			: event,
	)
}

export async function listAssetEvents(params: {
	operationId: string
	assetId: string
	userId: string
	viewerOrganizationId: string | null
	kinds?: ReadonlyArray<AssetSheetEventKind>
	cursor?: AssetSheetCursor
	limit: number
}): Promise<{ events: AssetSheetEvent[]; nextCursor: AssetSheetCursor | null }> {
	const scope: Scope = { ...params, take: params.limit + 1 }
	const wants = (kind: AssetSheetEventKind) => !params.kinds || params.kinds.includes(kind)
	const definitions = wants('status') ? await loadStatusDefinitions(params.operationId) : []
	const journalCodes = [
		...(wants('status') ? (['ASSET_STATUS_CHANGED'] as const) : []),
		...(wants('other') ? (['ASSET_CREATED', 'ASSET_TEAM_CHANGED'] as const) : []),
	]
	const sources: Array<Promise<AssetSheetEvent[]>> = []
	if (wants('dispatch')) sources.push(...DISPATCH_STEPS.map((step) => dispatchStep(scope, step)))
	if (journalCodes.length > 0) {
		sources.push(journalEvents(scope, journalCodes, params.viewerOrganizationId, definitions))
	}
	if (wants('status')) sources.push(resumedPositions(scope))
	if (wants('message')) sources.push(messageEvents(scope, params.userId))
	if (wants('crew')) sources.push(crewArrivals(scope), crewDepartures(scope))
	if (wants('other')) {
		sources.push(
			alertEvents(scope, 'ALERT_RAISED'),
			alertEvents(scope, 'ALERT_CLOSED'),
			soloOutingEvents(scope, 'SOLO_OUTING_STARTED'),
			soloOutingEvents(scope, 'SOLO_OUTING_ENDED'),
		)
	}
	const page = mergeAssetSheetPage(await Promise.all(sources), params.limit)
	return {
		events: await withDispatchActors(params.operationId, page.events),
		nextCursor: page.nextCursor,
	}
}
