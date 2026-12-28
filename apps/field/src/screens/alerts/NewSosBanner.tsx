import { Siren } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { Text } from '../../components/Text'
import type { ResponderAlert } from '../../hooks/useResponderAlerts'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../../theme'

// A SOS arrived while a detail is on screen. The detail stays; this red line above it
// says who, and opens that SOS.
export function NewSosBanner({ alert, onOpen }: { alert: ResponderAlert; onOpen: () => void }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const name = alert.userName ?? alert.assetName
	return (
		<TouchableOpacity
			style={styles.banner}
			onPress={onOpen}
			accessibilityRole="button"
			accessibilityLabel={t('field.alerts.newSosOpenLabel', { name })}
			testID="alerts-new-sos"
		>
			<Siren color={colors.destructiveForeground} size={20} />
			<Text style={styles.title} numberOfLines={1}>
				{t('field.alerts.newSos', { name })}
			</Text>
			<View style={styles.action}>
				<Text style={styles.actionText}>{t('field.alerts.newSosOpen')}</Text>
			</View>
		</TouchableOpacity>
	)
}

const useStyles = themedStyles((colors) => ({
	banner: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[3],
		minHeight: 48,
		paddingHorizontal: spacing[4],
		paddingVertical: spacing[2],
		backgroundColor: colors.dangerFill,
	},
	title: {
		flex: 1,
		fontSize: fontSize.base,
		fontFamily: fontFamily.heading.bold,
		color: colors.destructiveForeground,
	},
	action: {
		paddingHorizontal: spacing[3],
		paddingVertical: spacing[1],
		borderRadius: radius.xl,
		borderWidth: 1,
		borderColor: colors.destructiveForeground,
	},
	actionText: {
		fontSize: fontSize.sm,
		fontFamily: fontFamily.heading.bold,
		color: colors.destructiveForeground,
	},
}))
