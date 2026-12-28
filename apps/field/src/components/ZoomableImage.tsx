import { useRef } from 'react'
import { Animated, type GestureResponderEvent, PanResponder, StyleSheet } from 'react-native'

const MAX_SCALE = 4
// Below this, a pinch counts as « back to normal size » and paging comes back.
const ZOOM_THRESHOLD = 1.05

function pinchDistance(event: GestureResponderEvent): number | null {
	const [a, b] = event.nativeEvent.touches
	if (!a || !b) return null
	return Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY)
}

// One photo of the viewer: two fingers zoom, one finger moves a zoomed photo.
// Built on PanResponder (react-native itself): no gesture library is allowed in.
// `onZoomChange` lets the viewer stop paging while a photo is zoomed.
export function ZoomableImage({
	uri,
	width,
	height,
	onZoomChange,
}: {
	uri: string
	width: number
	height: number
	onZoomChange: (zoomed: boolean) => void
}) {
	const scale = useRef(new Animated.Value(1)).current
	const pan = useRef(new Animated.ValueXY()).current
	const gesture = useRef({ scale: 1, startScale: 1, startDistance: 0, x: 0, y: 0 }).current

	const responder = useRef(
		PanResponder.create({
			onStartShouldSetPanResponder: (event) =>
				event.nativeEvent.touches.length === 2 || gesture.scale > 1,
			onMoveShouldSetPanResponder: (event) =>
				event.nativeEvent.touches.length === 2 || gesture.scale > 1,
			onPanResponderTerminationRequest: () => false,
			onPanResponderGrant: () => {
				gesture.startDistance = 0
				onZoomChange(true)
			},
			onPanResponderMove: (event, state) => {
				const distance = pinchDistance(event)
				if (distance !== null) {
					if (gesture.startDistance === 0) {
						gesture.startDistance = distance
						gesture.startScale = gesture.scale
					}
					const next = (gesture.startScale * distance) / gesture.startDistance
					gesture.scale = Math.min(MAX_SCALE, Math.max(1, next))
					scale.setValue(gesture.scale)
				} else if (gesture.scale > 1) {
					pan.setValue({ x: gesture.x + state.dx, y: gesture.y + state.dy })
				}
			},
			onPanResponderRelease: (_event, state) => {
				if (gesture.startDistance === 0) {
					gesture.x += state.dx
					gesture.y += state.dy
				}
				if (gesture.scale < ZOOM_THRESHOLD) {
					gesture.scale = 1
					gesture.x = 0
					gesture.y = 0
					Animated.spring(scale, { toValue: 1, useNativeDriver: true }).start()
					Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: true }).start()
				}
				onZoomChange(gesture.scale > 1)
			},
		}),
	).current

	return (
		<Animated.Image
			{...responder.panHandlers}
			source={{ uri }}
			resizeMode="contain"
			style={[
				styles.image,
				{ width, height },
				{ transform: [{ translateX: pan.x }, { translateY: pan.y }, { scale }] },
			]}
		/>
	)
}

const styles = StyleSheet.create({ image: { alignSelf: 'center' } })
