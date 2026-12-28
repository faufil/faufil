import type { CameraRef } from '@maplibre/maplibre-react-native'
import { type Dispatch, type RefObject, type SetStateAction, useEffect, useState } from 'react'

import { flyAfterUnfollow } from '../lib/flight-after-unfollow'

interface Target {
	lat: number
	lon: number
}

// Stops following, then flies once the Camera no longer holds the follow framing
// (dropping the follow `center` sends a `stop` that cut a flight short), from a later task on
// iPhone. A fresh object per call, so choosing the same result twice flies twice.
export function useFlightOnceUnfollowed(
	cameraRef: RefObject<CameraRef | null>,
	cameraFollowEnabled: boolean,
	setCameraFollowEnabled: Dispatch<SetStateAction<boolean>>,
) {
	const [flight, setFlight] = useState<Target | null>(null)
	useEffect(() => {
		if (flight && !cameraFollowEnabled)
			return flyAfterUnfollow(cameraRef, flight, () => setFlight(null))
	}, [flight, cameraFollowEnabled, cameraRef])

	return (target: Target) => {
		// Stop auto-recenter so the next own fix doesn't pull the camera back.
		setCameraFollowEnabled(false)
		setFlight({ lat: target.lat, lon: target.lon })
	}
}
