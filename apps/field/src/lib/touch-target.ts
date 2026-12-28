import { type Insets, Platform } from 'react-native'

// The smallest touch target each platform asks for: 44 pt on iPhone,
// 48 dp on Android.
export function minTouchTarget(os: typeof Platform.OS = Platform.OS): number {
	return os === 'android' ? 48 : 44
}

export const MIN_TOUCH_TARGET = minTouchTarget()

// The hitSlop that brings a control of this drawn size up to the floor. Without a
// width, only the height grows: segments of a pill sit side by side.
export function hitSlopToReach(
	size: { height: number; width?: number },
	os: typeof Platform.OS = Platform.OS,
): Insets {
	const floor = minTouchTarget(os)
	const vertical = Math.max(0, Math.ceil((floor - size.height) / 2))
	const horizontal = size.width === undefined ? 0 : Math.max(0, Math.ceil((floor - size.width) / 2))
	return { top: vertical, bottom: vertical, left: horizontal, right: horizontal }
}

// An icon or a short text control is drawn 16 high, and this slop brings it to
// the floor. A text control spreads SHORT_TEXT_LINE into its style: without a fixed line
// height, Lato at 12 px draws 14.4 and the target falls short (42.4 on iPhone, 46.4 on Android).
const SHORT_CONTROL_HEIGHT = 16
export const SHORT_TEXT_LINE = { lineHeight: SHORT_CONTROL_HEIGHT }
export const GENEROUS_HIT_SLOP = hitSlopToReach({
	height: SHORT_CONTROL_HEIGHT,
	width: SHORT_CONTROL_HEIGHT,
})
