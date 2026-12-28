// What the server notices about the active Sorties en solo, once a
// minute (the watch loop of apps/api). A phone in a dead zone can report nothing:
// it is the absence of news at the deadline that warns the Responsable.
import {
	and,
	assetPositions,
	assetStatusDefinitions,
	assets,
	db,
	eq,
	isNull,
	operations,
	soloOutings,
} from '@faufil/db'

import { runInBackground } from './background-task'
import { evaluateNoMovement } from './solo-outing-motion'
import {
	type SoloOutingEvaluation,
	evaluateBattery,
	evaluateMissedCheckIn,
	evaluateSignalLost,
} from './solo-outing-watch-causes'

export type { SoloOutingEvaluation }

// One pass. Idempotent: an Alerte already active for a Sortie and cause is never opened
// twice (partial unique index), and an Alerte already closed is never closed twice.
export async function evaluateSoloOutings(now: Date): Promise<SoloOutingEvaluation> {
	const active = await db
		.select({
			outing: soloOutings,
			statusCode: assetStatusDefinitions.code,
			lastCapturedAt: assetPositions.lastCapturedAt,
			batteryThreshold: operations.batteryLowThresholdPercent,
			noMovementEnabled: operations.soloNoMovementEnabled,
		})
		.from(soloOutings)
		.innerJoin(operations, eq(operations.id, soloOutings.operationId))
		.innerJoin(assets, eq(assets.id, soloOutings.assetId))
		.innerJoin(assetStatusDefinitions, eq(assetStatusDefinitions.id, assets.statusId))
		.leftJoin(assetPositions, eq(assetPositions.assetId, soloOutings.assetId))
		.where(and(isNull(soloOutings.endedAt), eq(operations.status, 'ACTIVE')))

	const result: SoloOutingEvaluation = { opened: 0, closed: 0 }
	for (const row of active) {
		// One Sortie failing must not blind the others.
		await runInBackground('solo-outing.evaluate', { soloOutingId: row.outing.id }, () =>
			evaluateOne(row, now, result),
		)
	}
	return result
}

interface ActiveOuting {
	outing: Outing
	statusCode: string | null
	lastCapturedAt: Date | null
	batteryThreshold: number
	noMovementEnabled: boolean
}

type Outing = typeof soloOutings.$inferSelect

// One function per cause, each under the complexity limit.
async function evaluateOne(row: ActiveOuting, now: Date, result: SoloOutingEvaluation) {
	if (await evaluateMissedCheckIn(row.outing, now)) result.opened += 1
	await evaluateSignalLost(row, now, result)
	await evaluateBattery(row.outing, row.batteryThreshold, now, result)
	const noMovement = {
		outing: row.outing,
		statusCode: row.statusCode,
		detectionEnabled: row.noMovementEnabled,
	}
	if (await evaluateNoMovement(noMovement, now)) result.opened += 1
}
