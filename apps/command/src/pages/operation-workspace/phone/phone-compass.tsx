import { useEffect, useState } from 'react'
import { NavigationControl, useMap } from 'react-map-gl/maplibre'

// On a phone, no + and − (two fingers zoom), the compass only once the map is turned or tilted.
// Touched, it puts the north back up and keeps the 3D tilt (no `visualizePitch`). Inside the map.

export function isTurnedOrTilted(bearing: number, pitch: number): boolean {
	return Math.round(bearing) % 360 !== 0 || Math.round(pitch) !== 0
}

export function PhoneCompass() {
	const { current: map } = useMap()
	const [shown, setShown] = useState(false)
	useEffect(() => {
		if (!map) return
		const update = () => setShown(isTurnedOrTilted(map.getBearing(), map.getPitch()))
		update()
		map.on('rotate', update)
		map.on('pitch', update)
		return () => {
			map.off('rotate', update)
			map.off('pitch', update)
		}
	}, [map])
	return shown ? <NavigationControl showZoom={false} /> : null
}
