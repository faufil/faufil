// The two measures MainTabs runs alongside position tracking, in one call: the motion measure
// of a Sortie en solo (stopped by a Pause) and the Mesures du téléphone.
import type { LocationReading } from '../lib/location/types'
import { usePhoneMeasures } from './usePhoneMeasures'
import { useSoloMotionMeasure } from './useSoloMotionMeasure'

export function useTrackingMeasures(
	trackedOperationId: string | null,
	paused: boolean,
	solo: { outing: unknown; endQueued: boolean },
	lastReading: LocationReading | null,
): void {
	const soloRunning = solo.outing !== null && !solo.endQueued
	useSoloMotionMeasure(soloRunning && !paused)
	usePhoneMeasures({
		operationId: trackedOperationId,
		paused,
		soloOutingActive: soloRunning,
		lastReadingAt: lastReading?.capturedAt ?? null,
	})
}
