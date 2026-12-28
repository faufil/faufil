import { useWindowDimensions } from 'react-native'
import { computeMaxBubbleWidth } from '../lib/message-bubble-width'

// MessageBubbleGroup's only call site for computeMaxBubbleWidth, always
// with hasAvatarGutter=true, self bubbles included: see that function's own
// doc comment for why the gutter reservation applies unconditionally, even on
// the side that never renders an avatar.
export function useMaxBubbleWidth(): number {
	const { width } = useWindowDimensions()
	return computeMaxBubbleWidth(width, true)
}
