import { useEffect } from 'react'

import { stopPositionTracking } from '../lib/stop-tracking'

// Once the Operation is known to be CLOSED, end position tracking for real. The
// server already drops every position captured after `closedAt`, so this only spares the
// battery and the user a device that keeps recording into the void. Reopening needs no
// counterpart: the tracking hook restarts on its own when `operationId` is passed again.
export function useStopTrackingWhenClosed(operationClosed: boolean): void {
	useEffect(() => {
		if (operationClosed) void stopPositionTracking('operation-closed')
	}, [operationClosed])
}
