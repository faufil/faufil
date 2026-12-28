import { useEffect, useRef, useState } from 'react'

// Returns `value`, updated at most once per animation frame. A range
// input can fire several `change` events between two paints; whatever is derived
// from this value (the replay map state) is then rebuilt once per frame, with the
// latest value, never for an intermediate one nobody would see.
export function useAnimationFrameValue<T>(value: T): T {
	const [shown, setShown] = useState(value)
	const latestRef = useRef(value)
	latestRef.current = value
	const frameRef = useRef(0)

	useEffect(() => {
		if (frameRef.current !== 0 || Object.is(value, shown)) return
		frameRef.current = requestAnimationFrame(() => {
			frameRef.current = 0
			setShown(latestRef.current)
		})
	}, [value, shown])

	useEffect(
		() => () => {
			cancelAnimationFrame(frameRef.current)
			frameRef.current = 0
		},
		[],
	)

	return shown
}
