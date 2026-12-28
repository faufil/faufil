import type { ReactNode } from 'react'
import { View } from 'react-native'

import { MapSearchBar, type MapSearchController } from '../components/MapSearchBar'
import { Text } from '../components/Text'
import {
	MAP_EDGE_PX,
	MAP_TOP_ROW_HEIGHT_PX,
	SOS_BUTTON_WIDTH_PX,
	mapCardsTop,
	sosButtonFrame,
} from '../lib/map-chrome-layout'
import { fontFamily, radius, shadow, themedStyles } from '../theme'

interface Props {
	safeTop: number
	operationName: string
	sosSlot: ReactNode
	// The floating cards under the top row (restored cache, next turn, destination).
	children: ReactNode
	onCardsHeight: (height: number) => void
	search: MapSearchController
}

// The map's top: a veil under the status bar, the Operation's name or the open
// search, the SOS at its fixed place (`sosButtonFrame` alone sets it), then the floating cards.
export function MapScreenTopChrome({
	safeTop,
	operationName,
	sosSlot,
	children,
	onCardsHeight,
	search,
}: Props) {
	const styles = useStyles()
	const sos = sosButtonFrame(safeTop, 0)
	const rowRight = sosSlot ? MAP_EDGE_PX * 2 + SOS_BUTTON_WIDTH_PX : MAP_EDGE_PX
	const rowStyle = { top: sos.y, right: rowRight }
	return (
		<>
			<View style={[styles.statusBarVeil, { height: safeTop }]} pointerEvents="none" />
			<View style={[styles.nameRow, rowStyle]} pointerEvents="box-none">
				{operationName !== '' && !search.open && (
					<Text style={styles.name} numberOfLines={1} testID="map-operation-name">
						{operationName}
					</Text>
				)}
			</View>
			<View
				style={[styles.cards, { top: mapCardsTop(safeTop) }]}
				pointerEvents="box-none"
				onLayout={(event) => onCardsHeight(event.nativeEvent.layout.height)}
			>
				{children}
			</View>
			<MapSearchBar search={search} rowTop={sos.y} rowRight={rowStyle.right} />
			{sosSlot && (
				<View style={[styles.sosSlot, { top: sos.y }]} pointerEvents="box-none" testID="sos-slot">
					{sosSlot}
				</View>
			)}
		</>
	)
}

const useStyles = themedStyles((colors) => ({
	statusBarVeil: {
		position: 'absolute',
		top: 0,
		left: 0,
		right: 0,
		backgroundColor: colors.statusBarVeil,
	},
	nameRow: {
		position: 'absolute',
		left: MAP_EDGE_PX,
		height: MAP_TOP_ROW_HEIGHT_PX,
		flexDirection: 'row',
		alignItems: 'center',
	},
	name: {
		maxWidth: '100%',
		height: 36,
		lineHeight: 36,
		paddingHorizontal: 14,
		borderRadius: 18,
		overflow: 'hidden',
		backgroundColor: colors.floatingCard,
		fontSize: 15,
		fontFamily: fontFamily.semibold,
		color: colors.foreground,
		...shadow.md,
	},
	// Each card keeps its own look; together they float as one rounded block.
	cards: {
		position: 'absolute',
		left: MAP_EDGE_PX,
		right: MAP_EDGE_PX,
		borderRadius: radius.xl,
		overflow: 'hidden',
	},
	sosSlot: { position: 'absolute', right: MAP_EDGE_PX },
}))
