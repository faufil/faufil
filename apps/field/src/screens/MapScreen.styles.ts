import {
	MAP_BOTTOM_ROW_PX,
	MAP_EDGE_PX,
	MAP_MESSAGES_BOTTOM_PX,
	MAP_SCALE_BAR_BOTTOM_PX,
	MAP_SCALE_BAR_HEIGHT_PX,
} from '../lib/map-chrome-layout'
import { MAP_CONTROL_SIZE_PX } from '../lib/map-layout'
import { fontFamily, fontSize, shadow, spacing, themedStyles } from '../theme'

// MapScreen's own style sheet, extracted verbatim out of the screen's
// file (no visual/behavioral change) purely to shrink it — see MapScreen's
// own top-of-file comment on the 1 000-line acceptance criterion. Layout
// constants live in lib/map-chrome-layout.ts, where they are tested.

// The toasts are passing messages too: just above the bottom row, like the rest.
export const MAP_TOAST_BOTTOM_PX = MAP_MESSAGES_BOTTOM_PX

// The round buttons of the bottom row.
const ROUND_FAB = {
	position: 'absolute',
	bottom: MAP_BOTTOM_ROW_PX,
	width: 48,
	height: 48,
	borderRadius: 24,
	alignItems: 'center',
	justifyContent: 'center',
	...shadow.sm,
} as const

export const useMapScreenStyles = themedStyles((colors) => ({
	root: { flex: 1 },
	mapContainer: { flex: 1 },
	map: { flex: 1 },
	// Passing messages and the locating pill, stacked above the bottom row.
	messages: {
		position: 'absolute',
		left: MAP_EDGE_PX,
		right: MAP_EDGE_PX,
		bottom: MAP_MESSAGES_BOTTOM_PX,
		alignItems: 'center',
		gap: spacing[2],
	},
	overlay: { alignItems: 'center', gap: spacing[2] },
	overlayText: {
		fontSize: fontSize.sm,
		color: colors.mutedForeground,
		backgroundColor: colors.card,
		paddingVertical: spacing[1],
		paddingHorizontal: spacing[3],
		borderRadius: 999,
		overflow: 'hidden',
	},
	// The acquisition placeholder that stands in for the whole map
	// area (rather than a floating pill, see its own JSX comment) until there is
	// something real to frame the camera on.
	overlayFullScreen: {
		position: 'absolute',
		top: 0,
		left: 0,
		right: 0,
		bottom: 0,
		backgroundColor: colors.background,
		alignItems: 'center',
		justifyContent: 'center',
		gap: spacing[2],
	},
	routeNotice: {
		alignSelf: 'stretch',
		flexDirection: 'row',
		alignItems: 'flex-start',
		gap: spacing[2],
		backgroundColor: colors.card,
		paddingVertical: spacing[2],
		paddingHorizontal: spacing[3],
		borderRadius: 8,
		...shadow.sm,
	},
	routeNoticeText: {
		flex: 1,
		fontSize: fontSize.xs,
		color: colors.cardForeground,
	},
	// Wraps the identical `<X size={16} />` close affordance the other overlays use.
	routeNoticeClose: {
		width: 24,
		height: 24,
		alignItems: 'center',
		justifyContent: 'center',
		flexShrink: 0,
	},
	// On a see-through pill (the status bar's veil, dark in dark theme), readable
	// over the place names of the Plan IGN.
	scaleBarContainer: {
		position: 'absolute',
		bottom: MAP_SCALE_BAR_BOTTOM_PX,
		left: MAP_EDGE_PX,
		height: MAP_SCALE_BAR_HEIGHT_PX,
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[1] + 2,
		paddingHorizontal: spacing[2],
		borderRadius: MAP_SCALE_BAR_HEIGHT_PX / 2,
		backgroundColor: colors.statusBarVeil,
	},
	scaleBarTrack: { height: 3, borderRadius: 2, backgroundColor: colors.foreground },
	scaleBarLabel: {
		fontSize: fontSize.xs,
		fontFamily: fontFamily.semibold,
		color: colors.foreground,
	},
	// The « + », bottom-left, the twin of « Me localiser » (planche 2).
	createPoiFab: { ...ROUND_FAB, backgroundColor: colors.card, left: MAP_EDGE_PX },
	// bottom-right, on the bottom row with the « + » and « Partir en solo ».
	centerOnMeFab: { ...ROUND_FAB, backgroundColor: colors.card, right: MAP_EDGE_PX },
	// Discreet, with the other passing messages.
	routeComputingPill: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[2],
		backgroundColor: colors.card,
		paddingVertical: spacing[2],
		paddingHorizontal: spacing[3],
		borderRadius: 999,
		...shadow.sm,
	},
	routeComputingPillText: {
		fontSize: fontSize.sm,
		color: colors.cardForeground,
	},
	// « Affichage de la carte », top of the left column (`top` inline).
	mapSettingsButton: {
		position: 'absolute',
		left: MAP_EDGE_PX,
		width: MAP_CONTROL_SIZE_PX,
		height: MAP_CONTROL_SIZE_PX,
		borderRadius: MAP_CONTROL_SIZE_PX / 2,
		backgroundColor: colors.card,
		alignItems: 'center',
		justifyContent: 'center',
		...shadow.sm,
	},
}))
