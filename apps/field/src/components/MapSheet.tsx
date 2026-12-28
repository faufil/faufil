import { NavigationContext } from '@react-navigation/native'
import { type ReactNode, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Animated, BackHandler, type DimensionValue, PanResponder, View } from 'react-native'

import { useAnimatedSheetVisibility } from '../hooks/useAnimatedSheetVisibility'
import { useSafeAreaBottomInset } from '../hooks/useSafeAreaBottomInset'
import { focusElement, takeSheetOrigin } from '../lib/accessibility-focus'
import { registerOpenMapSheet } from '../lib/map-sheet-presence'
import { themedStyles } from '../theme'
import { MapSheetBody, MapSheetFrame } from './MapSheetFrame'
import { ToMapSheetHost } from './MapSheetPortal'

interface Props {
	visible: boolean
	onClose: () => void
	header?: ReactNode // stays put while the body scrolls: the close button stays in reach
	children?: ReactNode
	// Drawn over the sheet (the ⋯ menu), given the header's height to sit under it.
	overlay?: (headerHeight: number) => ReactNode
	// False where tabs stay under the sheet (« Moi »): it neither hides nor pads for them.
	coversTabs?: boolean
	followsKeyboard?: boolean // See MapSheetFrame; so is `scrollable`
	scrollable?: boolean
	onHeight?: (height: number) => void // Keeps the reticle above the sheet
	maxHeight?: DimensionValue // The Tournée keeps its map in view
}

const OFFSCREEN_TRANSLATE_Y = 600
const CLOSE_DRAG_PX = 80 // a drag down past it, or a flick faster than CLOSE_VELOCITY, closes
const CLOSE_VELOCITY = 0.8

// No veil and no `Modal` (a window of its own, swallowing every touch): the map stays
// visible and the SOS usable. Drawn from MainTabs, over the tabs. Closed by the close
// button, a drag down, or Back; the screen reader lands on `SheetTitle`, and back on close.
export function MapSheet({
	visible,
	onClose,
	header,
	children,
	overlay,
	coversTabs = true,
	followsKeyboard = false,
	scrollable = true,
	onHeight,
	maxHeight = '85%',
}: Props) {
	const styles = useStyles()
	const { mounted, progress } = useAnimatedSheetVisibility(visible)
	const bottomInset = useSafeAreaBottomInset()
	const navigation = useContext(NavigationContext)
	const [headerHeight, setHeaderHeight] = useState(0)
	const onCloseRef = useRef(onClose)
	onCloseRef.current = onClose

	const translateY = useMemo(
		() => progress.interpolate({ inputRange: [0, 1], outputRange: [OFFSCREEN_TRANSLATE_Y, 0] }),
		[progress],
	)
	// JS-driven, on its own layer: it can't share a node with the native-driven `progress`.
	const dragY = useRef(new Animated.Value(0)).current
	const panResponder = useMemo(
		() =>
			PanResponder.create({
				onMoveShouldSetPanResponder: (_event, gesture) =>
					gesture.dy > 8 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
				onPanResponderMove: (_event, gesture) => dragY.setValue(Math.max(0, gesture.dy)),
				onPanResponderRelease: (_event, gesture) => {
					if (gesture.dy > CLOSE_DRAG_PX || gesture.vy > CLOSE_VELOCITY) {
						onCloseRef.current()
						return
					}
					Animated.spring(dragY, { toValue: 0, useNativeDriver: false }).start()
				},
			}),
		[dragY],
	)

	useEffect(() => {
		if (!visible) return
		dragY.setValue(0)
		const release = coversTabs ? registerOpenMapSheet() : null
		const origin = takeSheetOrigin()
		// Last registered, first called: this runs before the screen's own Back handler
		// (leaving the Operation), and stops it there. Not while another tab is on screen.
		const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
			if (navigation && !navigation.isFocused()) return false
			onCloseRef.current()
			return true
		})
		return () => {
			subscription.remove()
			release?.()
			focusElement(origin)
		}
	}, [visible, coversTabs, dragY, navigation])

	if (!mounted) return null

	const sheet = (
		<MapSheetFrame followsKeyboard={followsKeyboard} bottomInset={coversTabs ? bottomInset : 0}>
			<Animated.View
				testID="map-sheet"
				onLayout={(event) => onHeight?.(event.nativeEvent.layout.height)}
				style={[
					styles.sheet,
					{ maxHeight, transform: [{ translateY }] },
					{ paddingBottom: 16 + (coversTabs ? bottomInset : 0) },
				]}
			>
				<Animated.View style={[styles.inner, { transform: [{ translateY: dragY }] }]}>
					<View
						{...panResponder.panHandlers}
						onLayout={(event) => setHeaderHeight(event.nativeEvent.layout.height)}
					>
						<View style={styles.handle} />
						{header}
					</View>
					<MapSheetBody scrollable={scrollable} underHeader={Boolean(header && children)}>
						{children}
					</MapSheetBody>
					{overlay?.(headerHeight)}
				</Animated.View>
			</Animated.View>
		</MapSheetFrame>
	)
	return coversTabs ? <ToMapSheetHost>{sheet}</ToMapSheetHost> : sheet
}

const useStyles = themedStyles((colors) => ({
	sheet: {
		backgroundColor: colors.card,
		borderTopLeftRadius: 18,
		borderTopRightRadius: 18,
		paddingTop: 8,
		paddingHorizontal: 16,
		// The design's own shadow, cast upward.
		shadowColor: colors.foreground,
		shadowOffset: { width: 0, height: -4 },
		shadowOpacity: 0.2,
		shadowRadius: 20,
		elevation: 16,
	},
	inner: { flexShrink: 1 },
	handle: {
		alignSelf: 'center',
		width: 40,
		height: 4,
		borderRadius: 2,
		backgroundColor: colors.border,
		marginBottom: 14,
	},
}))
