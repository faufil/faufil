import { useMemo } from 'react'

import { type ActivityBin, buildReplayActivity } from '@/lib/replay-activity'
import type { ReplayData } from '@/lib/replay-track'

const NO_ACTIVITY: ActivityBin[] = []

// The Rejeu activity strip's slices, from the session's history. Recomputed
// with the live tick so the strip spans the same [start, now] as the slider: 120
// slices × two binary searches per Moyen, once a second, nothing per frame.
export function useReplayActivity(
	data: ReplayData | null,
	operationStart: number | null,
	nowMs: number,
): ActivityBin[] {
	return useMemo(
		() =>
			data && operationStart != null
				? buildReplayActivity(data, operationStart, nowMs)
				: NO_ACTIVITY,
		[data, operationStart, nowMs],
	)
}
