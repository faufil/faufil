import { ChevronRight, type LucideIcon } from 'lucide-react-native'
import { TouchableOpacity, View } from 'react-native'

import { fontFamily, fontSize, spacing, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

// The lines of the « ⋯ » sheet of a running Sortie (SoloOutingMenuSheet).
export function Time({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
	const styles = useStyles()
	const { colors } = useTheme()
	return (
		<View style={styles.time}>
			<Icon size={14} color={colors.mutedForeground} />
			<Text style={styles.timeLabel}>{text}</Text>
		</View>
	)
}

export function Row(props: {
	icon: LucideIcon
	label: string
	onPress: () => void
	testID: string
}) {
	const styles = useStyles()
	const { colors } = useTheme()
	const Icon = props.icon
	return (
		<TouchableOpacity
			onPress={props.onPress}
			accessibilityRole="button"
			testID={props.testID}
			style={styles.row}
		>
			<Icon size={20} color={colors.foreground} />
			<Text style={styles.rowLabel}>{props.label}</Text>
			<ChevronRight size={18} color={colors.mutedForeground} />
		</TouchableOpacity>
	)
}

const useStyles = themedStyles((colors) => ({
	time: { flexDirection: 'row', alignItems: 'center', gap: spacing[1] },
	timeLabel: { fontSize: fontSize.sm, color: colors.mutedForeground },
	row: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[3],
		minHeight: 56,
		borderBottomWidth: 1,
		borderBottomColor: colors.border,
	},
	rowLabel: {
		flex: 1,
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
		color: colors.foreground,
	},
}))
