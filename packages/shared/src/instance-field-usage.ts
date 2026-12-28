// Usage of the App Terrain over 30 days, counted on the server: nothing is added to
// the app. Totals only, naming no one, so not written to the Instance register.
//
// People and versions come from `device_debug_log`: the app uploads its log on every return
// to the foreground, with or without notifications, and the table keeps 30 days.
// `device_registration` would miss a phone without notifications and loses its row on
// sign-out. Versions too old to upload their log are not counted.
//
// Messages and points are not counted: nothing tells whether they came from a phone or
// from the App Coordination.
import {
	alerts,
	and,
	count,
	db,
	desc,
	deviceDebugLogs,
	eq,
	gt,
	lte,
	operations,
	soloOutings,
	sql,
} from '@faufil/db'
import { type AlertCause, type OperationType, alertCauseSchema } from '@faufil/domain'
import { z } from 'zod'

export const FIELD_USAGE_WINDOW_DAYS = 30
const DAY_MS = 24 * 60 * 60 * 1000

const realTrainingSchema = z.object({ real: z.number(), training: z.number() })

export const fieldUsageSchema = z.object({
	people: z.object({ last30Days: z.number(), last7Days: z.number() }),
	// One row per (platform, app version), from each person's latest upload on that
	// platform: a person on two platforms appears under both.
	versions: z.array(
		z.object({
			platform: z.enum(['android', 'ios']),
			appVersion: z.string(),
			people: z.number(),
		}),
	),
	soloOutings: realTrainingSchema,
	// Every cause, zero included, so the card keeps a stable layout.
	alerts: z.array(realTrainingSchema.extend({ cause: alertCauseSchema })),
})

export type FieldUsage = z.infer<typeof fieldUsageSchema>

// The four queries, exposed so a test can check none of them reads the `log` column (it
// carries up to the whole diagnostic log of a phone).
export function fieldUsageQueries(now: Date) {
	const since = new Date(now.getTime() - FIELD_USAGE_WINDOW_DAYS * DAY_MS)
	const weekSince = new Date(now.getTime() - 7 * DAY_MS)
	const inUploadWindow = and(
		gt(deviceDebugLogs.createdAt, since),
		lte(deviceDebugLogs.createdAt, now),
	)

	const latestPerPersonAndPlatform = db
		.selectDistinctOn([deviceDebugLogs.userId, deviceDebugLogs.platform], {
			platform: deviceDebugLogs.platform,
			appVersion: deviceDebugLogs.appVersion,
		})
		.from(deviceDebugLogs)
		.where(inUploadWindow)
		.orderBy(deviceDebugLogs.userId, deviceDebugLogs.platform, desc(deviceDebugLogs.createdAt))
		.as('latest')

	return {
		people: db
			.select({
				last30Days: sql<number>`count(distinct ${deviceDebugLogs.userId})`.mapWith(Number),
				last7Days:
					sql<number>`count(distinct ${deviceDebugLogs.userId}) filter (where ${deviceDebugLogs.createdAt} > ${weekSince})`.mapWith(
						Number,
					),
			})
			.from(deviceDebugLogs)
			.where(inUploadWindow),
		versions: db
			.select({
				platform: latestPerPersonAndPlatform.platform,
				appVersion: latestPerPersonAndPlatform.appVersion,
				people: count(),
			})
			.from(latestPerPersonAndPlatform)
			.groupBy(latestPerPersonAndPlatform.platform, latestPerPersonAndPlatform.appVersion)
			.orderBy(
				latestPerPersonAndPlatform.platform,
				desc(count()),
				desc(latestPerPersonAndPlatform.appVersion),
			),
		soloOutings: db
			.select({ type: operations.type, total: count() })
			.from(soloOutings)
			.innerJoin(operations, eq(operations.id, soloOutings.operationId))
			.where(and(gt(soloOutings.startedAt, since), lte(soloOutings.startedAt, now)))
			.groupBy(operations.type),
		alerts: db
			.select({ cause: alerts.cause, type: operations.type, total: count() })
			.from(alerts)
			.innerJoin(operations, eq(operations.id, alerts.operationId))
			.where(and(gt(alerts.openedAt, since), lte(alerts.openedAt, now)))
			.groupBy(alerts.cause, operations.type),
	}
}

export async function getFieldUsage(now: Date = new Date()): Promise<FieldUsage> {
	const queries = fieldUsageQueries(now)
	const [[people], versions, outingRows, alertRows] = await Promise.all([
		queries.people,
		queries.versions,
		queries.soloOutings,
		queries.alerts,
	])

	const outingsOf = (type: OperationType) => outingRows.find((row) => row.type === type)?.total ?? 0
	const alertsOf = (cause: AlertCause, type: OperationType) =>
		alertRows.find((row) => row.cause === cause && row.type === type)?.total ?? 0

	return {
		people: { last30Days: people?.last30Days ?? 0, last7Days: people?.last7Days ?? 0 },
		versions,
		soloOutings: { real: outingsOf('REAL'), training: outingsOf('TRAINING') },
		alerts: alertCauseSchema.options.map((cause) => ({
			cause,
			real: alertsOf(cause, 'REAL'),
			training: alertsOf(cause, 'TRAINING'),
		})),
	}
}
