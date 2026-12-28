import { StyleSheet, View } from 'react-native'
import { Text } from './Text'

import { fontFamily, fontSize, radius, spacing } from '../theme'

interface Props {
	label: string
	backgroundColor: string
	textColor: string
}

// Generic small rounded label — extracted from two near-identical,
// independently hand-rolled pills: TeamScreen's team-level "Votre équipe"
// badge (light tint) and AssetRow's asset-level "Vous" badge (solid fill,
// per the design patterns spec). Colors stay caller-supplied rather than a
// fixed variant prop, since the two call sites deliberately use different
// weights of emphasis for different semantic strengths.
export function Pill({ label, backgroundColor, textColor }: Props) {
	// A row wrapper, not `alignSelf: 'flex-start'`: alignSelf overrides
	// the *cross* axis of whatever parent this sits in, which would re-anchor
	// the pill in AssetRow's and OperationPickerScreen's row-based callers.
	return (
		<View style={styles.wrapper}>
			<Text style={[styles.pill, { backgroundColor, color: textColor }]}>{label}</Text>
		</View>
	)
}

const styles = StyleSheet.create({
	wrapper: {
		flexDirection: 'row',
	},
	pill: {
		fontFamily: fontFamily.semibold,
		fontSize: fontSize.xs,
		borderRadius: radius.xl,
		paddingVertical: 2,
		paddingHorizontal: spacing[2],
		overflow: 'hidden',
	},
})
