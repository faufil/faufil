import { CloudOff, ShieldCheck } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { Text } from '../../components/Text'
import { formatClockTime } from '../../lib/format-clock-time'
import { fontFamily, fontSize, spacing, themedStyles, useTheme } from '../../theme'

// The Alertes screen's empty states and its section titles, out of AlertsScreen.
export function AlertsEmpty() {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	return (
		<View style={styles.empty} testID="alerts-empty">
			<View style={styles.shield}>
				<ShieldCheck color={colors.primaryStrong} size={36} />
			</View>
			<Text style={styles.emptyTitle} accessibilityRole="header">
				{t('field.alerts.emptyTitle')}
			</Text>
			<Text style={styles.emptyBody}>{t('field.alerts.emptyBody')}</Text>
		</View>
	)
}

// Without the Liaison the list may be stale: say so, and since when, instead of
// « Aucune alerte en cours ».
export function AlertsNoNews({ updatedAt }: { updatedAt: Date | null }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t, i18n } = useTranslation()
	return (
		<View style={styles.empty} testID="alerts-no-news" accessible>
			<CloudOff color={colors.mutedIcon} size={36} />
			<Text style={styles.emptyTitle}>{t('field.alerts.noNewsTitle')}</Text>
			{updatedAt && (
				<Text style={styles.emptyBody}>
					{t('field.alerts.lastUpdate', { clock: formatClockTime(updatedAt, i18n.language) })}
				</Text>
			)}
		</View>
	)
}

export function AlertsSection({ title, children }: { title: string; children: React.ReactNode }) {
	const styles = useStyles()
	return (
		<View style={styles.section}>
			<Text style={styles.sectionTitle} accessibilityRole="header">
				{title}
			</Text>
			{children}
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	section: { gap: spacing[3] },
	sectionTitle: {
		fontSize: fontSize.lg,
		fontFamily: fontFamily.heading.bold,
		color: colors.foreground,
	},
	empty: { alignItems: 'center', gap: spacing[3], paddingVertical: spacing[8] },
	shield: {
		width: 72,
		height: 72,
		borderRadius: 36,
		backgroundColor: colors.primarySurface,
		alignItems: 'center',
		justifyContent: 'center',
		marginBottom: spacing[3],
	},
	emptyTitle: {
		fontSize: fontSize['2xl'],
		fontFamily: fontFamily.heading.bold,
		color: colors.foreground,
		textAlign: 'center',
	},
	emptyBody: {
		fontSize: fontSize.base,
		fontFamily: fontFamily.normal,
		color: colors.mutedForeground,
		textAlign: 'center',
	},
}))
