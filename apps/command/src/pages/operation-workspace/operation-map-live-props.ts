import type { useTimeTravelPlayback } from '@/hooks/use-time-travel-playback'
import { EMPTY_REPLAY_STATE } from '@/lib/replay-track'

import type { useOperationWorkspace } from './workspace-context'

// The Rejeu is read-only: every live interaction is off while it is open.
// A closed Operation refuses manual positions, Rejeu or not.
export function liveMapProps(isTimeTravel: boolean, ws: ReturnType<typeof useOperationWorkspace>) {
	const operationClosed = ws.operation?.status === 'CLOSED'
	if (isTimeTravel) {
		return {
			operationClosed,
			centeredAssetId: null,
			canManage: false,
			drawModeActive: false,
			drawPerimeterActive: false,
			debugPositionsAssetId: null,
			locateTarget: null,
		}
	}
	return {
		operationClosed,
		centeredAssetId: ws.centeredAssetId,
		canManage: ws.canManageOps,
		drawModeActive: ws.drawModeActive,
		drawPerimeterActive: ws.drawPerimeterActive,
		debugPositionsAssetId: ws.debugPositionsAssetId,
		locateTarget: ws.locateTarget,
	}
}

export function replayMapState(
	isTimeTravel: boolean,
	playback: ReturnType<typeof useTimeTravelPlayback>,
) {
	if (!isTimeTravel || playback.isLive) return null
	return playback.replayState ?? EMPTY_REPLAY_STATE
}
