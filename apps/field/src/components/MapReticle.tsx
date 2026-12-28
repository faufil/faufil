import { View } from 'react-native'

import type { ScreenPoint } from '../lib/reticle-point'
import { themedStyles } from '../theme'

// The aiming reticle. Only while « Ajouter un POI » is open, and at
// `point` (lib/reticle-point.ts): the centre of the map left visible above the sheet,
// the same point the type tap turns into coordinates.
//
// `pointerEvents="none"` on the wrapper is what lets it sit over the markers without
// stealing a tap from any of them — it is a sight, not a control. It renders above the
// map (and its markers) and below the sheets, by virtue of where MapScreen places it.
// Green, like planche 5: it is on screen for one task only, and must be found at once.
export function MapReticle({ point }: { point: ScreenPoint }) {
	const styles = useStyles()
	return (
		<View
			style={[styles.wrapper, { left: point.x - BOX / 2, top: point.y - BOX / 2 }]}
			pointerEvents="none"
			testID="map-reticle"
		>
			<View style={styles.ring} />
			<View style={[styles.tick, styles.tickTop]} />
			<View style={[styles.tick, styles.tickBottom]} />
			<View style={[styles.tick, styles.tickLeft]} />
			<View style={[styles.tick, styles.tickRight]} />
			<View style={styles.dot} />
		</View>
	)
}

const RING = 44
// Ticks cross the ring, as on planche 5.
const TICK_OFFSET = RING / 2
const TICK_LENGTH = 14
const BOX = RING + TICK_LENGTH * 2

const useStyles = themedStyles((colors) => ({
	// A fixed box centred on `point`; its children centre themselves inside it.
	wrapper: {
		position: 'absolute',
		width: BOX,
		height: BOX,
		alignItems: 'center',
		justifyContent: 'center',
	},
	ring: {
		position: 'absolute',
		width: RING,
		height: RING,
		borderRadius: RING / 2,
		borderWidth: 3,
		borderColor: colors.primary,
	},
	tick: { position: 'absolute', backgroundColor: colors.primary },
	tickTop: { width: 3, height: TICK_LENGTH, transform: [{ translateY: -TICK_OFFSET }] },
	tickBottom: { width: 3, height: TICK_LENGTH, transform: [{ translateY: TICK_OFFSET }] },
	tickLeft: { height: 3, width: TICK_LENGTH, transform: [{ translateX: -TICK_OFFSET }] },
	tickRight: { height: 3, width: TICK_LENGTH, transform: [{ translateX: TICK_OFFSET }] },
	dot: {
		position: 'absolute',
		width: 7,
		height: 7,
		borderRadius: 3.5,
		backgroundColor: colors.primary,
	},
}))
