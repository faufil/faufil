// What a manual position is refused for, before anything is written:
// a reading time in the future, and a Moyen in Pause for a position received by SMS or radio.
import { type ManualPositionSource, PAUSED_POSITION_REFUSED_MESSAGE } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { isAssetPaused } from './position-report'

// A reading time from the Coordination's clock: a minute of skew allowed.
const FUTURE_TOLERANCE_MS = 60_000

export async function assertManualPositionAccepted(
	assetId: string,
	capturedAt: Date,
	source: ManualPositionSource,
): Promise<void> {
	if (capturedAt.getTime() > Date.now() + FUTURE_TOLERANCE_MS) {
		throw new TRPCError({ code: 'BAD_REQUEST', message: 'Position time is in the future' })
	}
	if (source !== 'sms' && source !== 'radio') return
	// One meaning of « in Pause » for every write path.
	if (await isAssetPaused(assetId)) {
		throw new TRPCError({ code: 'PRECONDITION_FAILED', message: PAUSED_POSITION_REFUSED_MESSAGE })
	}
}
