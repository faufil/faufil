import { X } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'
import { fontFamily, fontSize, spacing, themedStyles, useTheme } from '../theme'
import { Text } from './Text'
import { GENEROUS_HIT_SLOP } from './hit-slop'

// The title and close button of the Moyen sheets (maquettes 04, 05).
export function SheetTitleBar({ title, onClose }: { title: string; onClose: () => void }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	return (
		<View style={styles.bar}>
			<Text style={styles.title} accessibilityRole="header">
				{title}
			</Text>
			<TouchableOpacity
				onPress={onClose}
				accessibilityRole="button"
				accessibilityLabel={t('field.changeAsset.close')}
				hitSlop={GENEROUS_HIT_SLOP}
			>
				<X size={24} color={colors.foreground} />
			</TouchableOpacity>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	bar: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		gap: spacing[3],
		marginBottom: spacing[2],
	},
	title: {
		flex: 1,
		fontSize: fontSize.lg,
		fontFamily: fontFamily.heading.bold,
		color: colors.foreground,
	},
}))
