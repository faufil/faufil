import { and, asc, assetPositionHistory, assignments, db, eq, gte, lte, users } from '@faufil/db'
import { z } from 'zod'

import { requireOperationRole } from './authorization'
import { protectedProcedure } from './trpc'

// The full replay history of an Operation, loaded once per replay
// session by the App PC and then read client-side at every frame (marker, trail and
// crew all from the same data). Columns rather than an array of objects: the payload
// is internal to the App PC and a long Operation can carry a six-figure row count.

// Guard rail on the total row count of one load. Above it the answer keeps the
// OLDEST rows (replay starts at the beginning of the Operation) and says `truncated`.
export const REPLAY_TRACK_ROW_CAP = 200_000

// The replay is a coordination tool: not the Observateur, even though
// it reads the live map. ACTEUR has Membre parity.
export const REPLAY_ROLES = ['ADMIN', 'EDITOR', 'MEMBER', 'ACTEUR'] as const

export interface ReplayTrackRow {
	assetId: string
	capturedAt: Date
	lat: number
	lon: number
	heading: number | null
}

export interface ReplayTrackColumns {
	assetId: string
	// epoch ms of `capturedAt`, ascending
	t: number[]
	lat: number[]
	lon: number[]
	heading: (number | null)[]
}

// 1e-6 degree is ~11 cm: well under any GPS fix, and it halves the JSON size of a
// coordinate.
function round6(value: number): number {
	return Math.round(value * 1e6) / 1e6
}

// Rows must arrive sorted by `capturedAt` ascending. The only reduction allowed is
// dropping a row identical to the previous one of the same Moyen (same lat/lon and
// heading): the replay's step function reads the same value either way. No
// interpolation, no sampling.
export function buildReplayTrackColumns(rows: ReadonlyArray<ReplayTrackRow>): ReplayTrackColumns[] {
	const byAsset = new Map<string, ReplayTrackColumns>()
	for (const row of rows) {
		let track = byAsset.get(row.assetId)
		if (!track) {
			track = { assetId: row.assetId, t: [], lat: [], lon: [], heading: [] }
			byAsset.set(row.assetId, track)
		}
		const lat = round6(row.lat)
		const lon = round6(row.lon)
		const last = track.t.length - 1
		if (
			last >= 0 &&
			track.lat[last] === lat &&
			track.lon[last] === lon &&
			track.heading[last] === row.heading
		) {
			continue
		}
		track.t.push(row.capturedAt.getTime())
		track.lat.push(lat)
		track.lon.push(lon)
		track.heading.push(row.heading)
	}
	return Array.from(byAsset.values())
}

export async function loadReplayTrack(params: {
	operationId: string
	since: Date
	until: Date
	rowCap?: number
}) {
	const rowCap = params.rowCap ?? REPLAY_TRACK_ROW_CAP
	// One global ORDER BY capturedAt with a LIMIT: a truncated answer cuts the most
	// recent rows of every Moyen alike, never a whole Moyen. The filter runs on
	// `asset_position_history_operation_asset_captured_idx`; the sort is a bounded
	// top-N.
	const rows = await db
		.select({
			assetId: assetPositionHistory.assetId,
			capturedAt: assetPositionHistory.capturedAt,
			lat: assetPositionHistory.lat,
			lon: assetPositionHistory.lon,
			heading: assetPositionHistory.heading,
		})
		.from(assetPositionHistory)
		.where(
			and(
				eq(assetPositionHistory.operationId, params.operationId),
				gte(assetPositionHistory.capturedAt, params.since),
				lte(assetPositionHistory.capturedAt, params.until),
			),
		)
		.orderBy(asc(assetPositionHistory.capturedAt), asc(assetPositionHistory.id))
		.limit(rowCap + 1)

	const truncated = rows.length > rowCap
	const tracks = buildReplayTrackColumns(truncated ? rows.slice(0, rowCap) : rows)

	// Every Assignment of the Operation, closed ones included: the crew at any T is
	// read client-side (`startedAt ≤ T < endedAt`). Small volume, sent whole.
	const assignmentRows = await db
		.select({
			assetId: assignments.assetId,
			userId: users.id,
			userName: users.name,
			startedAt: assignments.startedAt,
			endedAt: assignments.endedAt,
		})
		.from(assignments)
		.innerJoin(users, eq(users.id, assignments.userId))
		.where(eq(assignments.operationId, params.operationId))

	return {
		tracks,
		assignments: assignmentRows.map((row) => ({
			assetId: row.assetId,
			userId: row.userId,
			userName: row.userName,
			startedAt: row.startedAt.getTime(),
			endedAt: row.endedAt ? row.endedAt.getTime() : null,
		})),
		truncated,
	}
}

// `replay.track` (mounted in routers/replay.ts). `stateAt` stays for the MCP and
// other one-instant readers.
export const replayTrackProcedure = protectedProcedure
	.input(
		z.object({
			operationId: z.string().uuid(),
			since: z.coerce.date(),
			until: z.coerce.date(),
		}),
	)
	.output(
		z.object({
			tracks: z.array(
				z.object({
					assetId: z.string().uuid(),
					t: z.array(z.number()),
					lat: z.array(z.number()),
					lon: z.array(z.number()),
					heading: z.array(z.number().nullable()),
				}),
			),
			assignments: z.array(
				z.object({
					assetId: z.string().uuid(),
					userId: z.string(),
					userName: z.string(),
					startedAt: z.number(),
					endedAt: z.number().nullable(),
				}),
			),
			truncated: z.boolean(),
		}),
	)
	.query(async ({ ctx, input }) => {
		await requireOperationRole(ctx.session, input.operationId, [...REPLAY_ROLES])
		return loadReplayTrack(input)
	})
