import { BellOff, BellRing } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { Platform, TouchableOpacity, View } from 'react-native'

import type { AlertRinger } from '../hooks/useAlertRinger'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

// (screens 05, 06): an amber card at the top of the Alertes tab when an Alerte may
// stay silent on this phone, with the gesture that fixes it when the build can offer one.
export function RingerMutedCard({ ringer }: { ringer: AlertRinger | null }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	if (ringer?.kind !== 'muted') return null
	const { action } = ringer
	return (
		<View style={styles.muted} testID="alerts-ringer-muted">
			<View style={styles.mutedHead}>
				<BellOff color={colors.warningText} size={24} />
				<View style={styles.mutedText} accessible>
					<Text style={styles.mutedTitle}>{t('field.alerts.ringerMutedTitle')}</Text>
					<Text style={styles.mutedBody}>
						{t(
							Platform.OS === 'ios'
								? 'field.alerts.ringerMutedIos'
								: 'field.alerts.ringerMutedAndroid',
						)}
					</Text>
				</View>
			</View>
			{action && (
				<TouchableOpacity
					style={styles.allow}
					onPress={() => void action.run()}
					accessibilityRole="button"
					testID="alerts-ringer-allow"
				>
					<Text style={styles.allowLabel}>{t('field.alerts.ringerAllow')}</Text>
				</TouchableOpacity>
			)}
		</View>
	)
}

// (screen 05): said only when both grants are known to be there.
export function RingerRingsLine({ ringer }: { ringer: AlertRinger | null }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	if (ringer?.kind !== 'rings') return null
	return (
		<View style={styles.rings} testID="alerts-ringer-rings">
			<BellRing color={colors.primaryStrong} size={24} />
			<Text style={styles.ringsLabel}>{t('field.alerts.ringerGranted')}</Text>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	muted: {
		backgroundColor: colors.warningSurface,
		borderColor: colors.warningDivider,
		borderWidth: 1,
		borderRadius: radius.xl,
		padding: spacing[4],
		gap: spacing[4],
	},
	mutedHead: { flexDirection: 'row', gap: spacing[3], alignItems: 'flex-start' },
	mutedText: { flex: 1, gap: 2 },
	mutedTitle: { fontSize: fontSize.base, fontFamily: fontFamily.bold, color: colors.warningText },
	mutedBody: { fontSize: fontSize.base, fontFamily: fontFamily.normal, color: colors.warningText },
	allow: {
		minHeight: 48,
		borderRadius: radius.lg,
		backgroundColor: colors.primary,
		alignItems: 'center',
		justifyContent: 'center',
		paddingHorizontal: spacing[4],
		paddingVertical: spacing[2],
	},
	allowLabel: {
		fontSize: fontSize.base,
		fontFamily: fontFamily.bold,
		color: colors.primaryForeground,
	},
	rings: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[3],
		borderWidth: 1,
		borderColor: colors.border,
		borderRadius: radius.xl,
		padding: spacing[4],
		minHeight: 56,
	},
	ringsLabel: {
		flex: 1,
		fontSize: fontSize.base,
		fontFamily: fontFamily.normal,
		color: colors.foreground,
	},
}))
