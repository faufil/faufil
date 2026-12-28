import { View } from 'react-native'

import { fontFamily, themedStyles } from '../theme'
import { Text } from './Text'

// The bubble a « ? » opens (HelpTip), and also the one a late message's
// time opens. Absolute, above its anchor: never a `Modal`, which would swallow the next
// touch (see HelpTip.tsx). `bottom` is the anchor's height plus the arrow.
export function TipBubble({ text, bottom = 40 }: { text: string; bottom?: number }) {
	const styles = useStyles()
	return (
		// Wider than the anchor on both sides, so the bubble can centre over it.
		<View style={[styles.anchor, { bottom }]} pointerEvents="none">
			<View style={styles.bubble} accessibilityLiveRegion="polite" testID="help-tip-bubble">
				<Text style={styles.text}>{text}</Text>
			</View>
			<View style={styles.arrow} />
		</View>
	)
}

const ANCHOR_SPREAD = 200

const useStyles = themedStyles((colors) => ({
	anchor: {
		position: 'absolute',
		left: -ANCHOR_SPREAD,
		right: -ANCHOR_SPREAD,
		alignItems: 'center',
	},
	bubble: {
		backgroundColor: colors.foreground,
		borderRadius: 10,
		paddingVertical: 10,
		paddingHorizontal: 14,
	},
	text: {
		color: colors.background,
		fontSize: 15,
		fontFamily: fontFamily.medium,
	},
	// A square turned 45°, half hidden under the bubble.
	arrow: {
		width: 12,
		height: 12,
		marginTop: -7,
		backgroundColor: colors.foreground,
		transform: [{ rotate: '45deg' }],
	},
}))
