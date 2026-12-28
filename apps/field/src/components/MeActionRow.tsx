import { ChevronRight, type LucideIcon } from 'lucide-react-native'
import { TouchableOpacity } from 'react-native'

import { fontFamily, fontSize, spacing, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

// An action at the foot of the Moi card (maquettes 01 and 11): a 52 px row under
// a hairline, green icon and label, chevron. « Partir en solo », « Changer de moyen ».
export function MeActionRow({
	icon: Icon,
	label,
	onPress,
	testID,
}: { icon: LucideIcon; label: string; onPress: () => void; testID?: string }) {
	const styles = useStyles()
	const { colors } = useTheme()
	return (
		<TouchableOpacity
			style={styles.row}
			onPress={onPress}
			accessibilityRole="button"
			testID={testID}
		>
			<Icon size={18} color={colors.primaryStrong} />
			<Text style={styles.label}>{label}</Text>
			<ChevronRight size={18} color={colors.mutedForeground} />
		</TouchableOpacity>
	)
}

const useStyles = themedStyles((colors) => ({
	row: {
		minHeight: 52,
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[3],
		paddingHorizontal: spacing[4],
		borderTopWidth: 1,
		borderTopColor: colors.border,
	},
	label: {
		flex: 1,
		fontSize: fontSize.base,
		fontFamily: fontFamily.bold,
		color: colors.primaryStrong,
	},
}))
