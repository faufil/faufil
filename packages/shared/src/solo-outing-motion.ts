// The server half of « Immobilité » during a Sortie en solo. The phone
// notices when it stops and starts moving again (`reportMotion`); the server holds the
// deadline and opens the `no_movement` Alerte, like the Check-in.
import {
	and,
	db,
	eq,
	isNotNull,
	isNull,
	lt,
	or,
	soloOutingMotionSignals,
	soloOutings,
} from '@faufil/db'
import type { PhoneMotion, SoloOuting } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { openDoubtAlert } from './solo-outing-alerts'

const MINUTE_MS = 60_000

function latest(...dates: Array<Date | null>): Date {
	return new Date(Math.max(...dates.map((date) => date?.getTime() ?? 0)))
}

// The immobility delay of a new Sortie: the requested one, else the
// Operation's; null when it is not watched. A value is refused when the Operation has
// not turned the detection on.
export function resolveNoMovementMinutes(
	operation: { noMovementEnabled: boolean; noMovementMinutes: number },
	requested: number | null | undefined,
): number | null {
	if (requested === null) return null
	if (!operation.noMovementEnabled) {
		if (requested === undefined) return null
		throw new TRPCError({
			code: 'BAD_REQUEST',
			message: 'No-movement detection is disabled on this Operation',
		})
	}
	return requested ?? operation.noMovementMinutes
}

export interface MotionSignal {
	clientId: string
	state: PhoneMotion
	// How long ago the phone saw the change. Its clock is not trusted, so the
	// server dates the signal itself: reception minus age.
	ageSeconds: number
}

// Applies one motion signal to the Sortie. No effect when the Sortie is not watched for
// immobility, has ended, or the signal is a replay or older than the last one handled.
export async function applyMotionSignal(
	outing: SoloOuting,
	signal: MotionSignal,
	now: Date,
): Promise<SoloOuting | null> {
	if (outing.endedAt || outing.noMovementMinutes === null) return null
	const signalAt = new Date(
		Math.max(now.getTime() - signal.ageSeconds * 1000, outing.startedAt.getTime()),
	)
	if (outing.lastMotionSignalAt && signalAt <= outing.lastMotionSignalAt) return null

	// A phone already still stays still since the first time it said so.
	const stillSince = signal.state === 'still' ? (outing.stillSince ?? signalAt) : null
	return db.transaction(async (tx) => {
		const [recorded] = await tx
			.insert(soloOutingMotionSignals)
			.values({ soloOutingId: outing.id, clientId: signal.clientId, receivedAt: now })
			.onConflictDoNothing()
			.returning({ clientId: soloOutingMotionSignals.clientId })
		// A replay: already handled.
		if (!recorded) return null
		const [row] = await tx
			.update(soloOutings)
			.set({ stillSince, lastMotionSignalAt: signalAt })
			.where(
				and(
					eq(soloOutings.id, outing.id),
					isNull(soloOutings.endedAt),
					// The guard against a newer signal handled in between.
					or(isNull(soloOutings.lastMotionSignalAt), lt(soloOutings.lastMotionSignalAt, signalAt)),
				),
			)
			.returning()
		return row ?? null
	})
}

export interface NoMovementContext {
	outing: SoloOuting
	statusCode: string | null
	detectionEnabled: boolean
}

// One pass for one Sortie. Returns whether an Alerte was opened.
export async function evaluateNoMovement(
	{ outing, statusCode, detectionEnabled }: NoMovementContext,
	now: Date,
): Promise<boolean> {
	if (!detectionEnabled || outing.noMovementMinutes === null || outing.stillSince === null) {
		return false
	}
	// A Pause stops the SDK and an announced absence of network keeps the phone silent:
	// neither says anything about the person. Once it ends, the count starts from zero.
	const announcedAbsence = outing.noNetworkUntil !== null && outing.noNetworkUntil > now
	if (statusCode === 'unavailable' || announcedAbsence) {
		await db
			.update(soloOutings)
			.set({ stillSince: now })
			.where(
				and(
					eq(soloOutings.id, outing.id),
					isNotNull(soloOutings.stillSince),
					lt(soloOutings.stillSince, now),
				),
			)
		return false
	}
	// A Check-in while the phone stays still starts the delay again.
	const reference = latest(outing.stillSince, outing.lastCheckInAt, outing.noNetworkUntil)
	const graceEnd =
		reference.getTime() + (outing.noMovementMinutes + outing.graceMinutes) * MINUTE_MS
	if (now.getTime() < graceEnd) return false
	const minutes = Math.round((now.getTime() - reference.getTime()) / MINUTE_MS)
	const raised = await openDoubtAlert(
		outing,
		'no_movement',
		`aucun mouvement du téléphone depuis ${minutes} min.`,
		reference,
	)
	return raised !== null
}
