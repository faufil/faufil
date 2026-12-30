import { type ReactNode, useState } from 'react'
import { View } from 'react-native'

import { MapSearchBar, type MapSearchController } from '../components/MapSearchBar'
import type { MapSos } from '../components/MapSos'
import { SendPill } from '../components/SendPill'
import { SendsSheet } from '../components/SendsSheet'
import { useSends } from '../hooks/useSends'
import {
	MAP_EDGE_PX,
	MAP_TOP_ROW_HEIGHT_PX,
	SOS_BUTTON_WIDTH_PX,
	mapCardsTop,
	sosButtonFrame,
} from '../lib/map-chrome-layout'
import type { OutboxEntry } from '../lib/poi-outbox'
import { radius, themedStyles } from '../theme'

interface Props {
	safeTop: number
	operationId: string
	operationName: string
	outboxEntries: readonly OutboxEntry[]
	// The SOS button, and whether an SOS is up (the pill then keeps the Operation's name).
	sos: MapSos | undefined
	// The floating cards under the top row (restored cache, next turn, destination).
	children: ReactNode
	onCardsHeight: (height: number) => void
	search: MapSearchController
}

// The map's top: a veil under the status bar, the Operation's name (which shows each send
// and opens « Envois ») or the open search, the SOS at its fixed place (`sosButtonFrame`
// alone sets it), then the floating cards.
export function MapScreenTopChrome({
	safeTop,
	operationId,
	operationName,
	outboxEntries,
	sos: mapSos,
	children,
	onCardsHeight,
	search,
}: Props) {
	const styles = useStyles()
	const sends = useSends(operationId, outboxEntries, mapSos?.active)
	const [sendsOpen, setSendsOpen] = useState(false)
	const sosSlot = mapSos?.slot
	const sos = sosButtonFrame(safeTop, 0)
	const rowRight = sosSlot ? MAP_EDGE_PX * 2 + SOS_BUTTON_WIDTH_PX : MAP_EDGE_PX
	const rowStyle = { top: sos.y, right: rowRight }
	return (
		<>
			<View style={[styles.statusBarVeil, { height: safeTop }]} pointerEvents="none" />
			<View style={[styles.nameRow, rowStyle]} pointerEvents="box-none">
				{operationName !== '' && !search.open && (
					<SendPill
						pill={sends.pill}
						operationName={operationName}
						onPress={() => setSendsOpen(true)}
					/>
				)}
			</View>
			{sendsOpen && (
				<SendsSheet
					visible
					onClose={() => setSendsOpen(false)}
					internet={sends.internet}
					serverDown={sends.serverDown}
					rows={sends.rows()}
				/>
			)}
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
