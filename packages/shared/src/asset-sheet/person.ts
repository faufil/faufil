import {
	and,
	assets,
	assignments,
	db,
	desc,
	eq,
	operationMembers,
	positions,
	sql,
	users,
} from '@faufil/db'
import type { AssetSheetPerson, OperationRole } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { REPLAY_ROLES } from '../replay-track'

// The sheet of one person in this Operation, for any member. What the
// caller may not see is `null`: the Moyens the person crewed for the Rejeu roles, the
// e-mail and the past battery for an Admin or an Éditeur.

export const BATTERY_HISTORY_MAX_POINTS = 200

// Every reading with a battery level since the first one, thinned evenly to at most 200.
async function batteryHistory(
	operationId: string,
	userId: string,
): Promise<AssetSheetPerson['batteryHistory']> {
	const result = await db.execute<{ at_ms: string; level: number }>(sql`
		select extract(epoch from captured_at) * 1000 as at_ms, level
		from (
			select captured_at, battery_level as level,
				row_number() over (order by captured_at) as rank, count(*) over () as total
			from positions
			where operation_id = ${operationId} and user_id = ${userId} and battery_level is not null
		) readings
		where (rank - 1) % greatest(1, ceil(total / ${BATTERY_HISTORY_MAX_POINTS}::numeric)) = 0
		order by captured_at
	`)
	return result.rows.map((row) => ({ capturedAt: new Date(Number(row.at_ms)), level: row.level }))
}

export async function readPerson(params: {
	operationId: string
	userId: string
	viewerRole: OperationRole
}): Promise<AssetSheetPerson> {
	const { operationId, userId, viewerRole } = params
	const [[person], [member], [crewed]] = await Promise.all([
		db.select({ name: users.name, email: users.email }).from(users).where(eq(users.id, userId)),
		db
			.select({ role: operationMembers.role })
			.from(operationMembers)
			.where(
				and(eq(operationMembers.operationId, operationId), eq(operationMembers.userId, userId)),
			),
		db
			.select({ id: assignments.id })
			.from(assignments)
			.where(and(eq(assignments.operationId, operationId), eq(assignments.userId, userId)))
			.limit(1),
	])
	// Someone who left the Operation keeps a sheet while appearing in its crews.
	if (!person || (!member && !crewed)) throw new TRPCError({ code: 'NOT_FOUND' })

	const seesPast = (REPLAY_ROLES as ReadonlyArray<OperationRole>).includes(viewerRole)
	const seesPrivate = viewerRole === 'ADMIN' || viewerRole === 'EDITOR'
	const [[last], crews, battery] = await Promise.all([
		db
			.select({
				capturedAt: positions.capturedAt,
				accuracy: positions.accuracy,
				batteryLevel: positions.batteryLevel,
			})
			.from(positions)
			.where(and(eq(positions.operationId, operationId), eq(positions.userId, userId)))
			.orderBy(desc(positions.capturedAt))
			.limit(1),
		seesPast
			? db
					.select({
						assetId: assignments.assetId,
						assetName: assets.name,
						startedAt: assignments.startedAt,
						endedAt: assignments.endedAt,
					})
					.from(assignments)
					.innerJoin(assets, eq(assets.id, assignments.assetId))
					.where(and(eq(assignments.operationId, operationId), eq(assignments.userId, userId)))
					.orderBy(desc(assignments.startedAt))
			: null,
		seesPrivate ? batteryHistory(operationId, userId) : null,
	])
	return {
		userId,
		name: person.name,
		role: (member?.role as OperationRole | undefined) ?? null,
		lastPosition: last ?? null,
		assets: crews,
		email: seesPrivate ? person.email : null,
		batteryHistory: battery,
	}
}
