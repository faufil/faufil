import { ChevronRight, WifiOff } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { formatClockTime } from '../lib/format-clock-time'
import type { MePositionWarning } from '../lib/me-position-warning'
import { fontFamily, fontSize, spacing, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

const LABEL: Record<MePositionWarning, string> = {
	stalled: 'field.asset.trackingStalled',
	waiting: 'field.asset.trackingWaiting',
}

// Maquette 11: the amber row in the Moi card when the position no longer leaves,
// with « Dernier envoi à 20:41 » when known. Opens the same detail sheet as Plus.
export function MePositionRow({
	warning,
	lastReportedAt,
	onPress,
}: { warning: MePositionWarning; lastReportedAt: Date | null; onPress: () => void }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t, i18n } = useTranslation()
	const title = t(LABEL[warning])
	const detail = lastReportedAt
		? t('field.asset.lastSentAt', { time: formatClockTime(lastReportedAt, i18n.language) })
		: null
	return (
		<TouchableOpacity
			style={styles.row}
			onPress={onPress}
			accessibilityRole="button"
			accessibilityLabel={detail ? `${title}. ${detail}` : title}
			testID="me-position-warning"
		>
			<WifiOff size={20} color={colors.warningText} />
			<View style={styles.text}>
				<Text style={styles.title}>{title}</Text>
				{detail && <Text style={styles.detail}>{detail}</Text>}
			</View>
			<ChevronRight size={18} color={colors.warningText} />
		</TouchableOpacity>
	)
}

const useStyles = themedStyles((colors) => ({
	row: {
		minHeight: 60,
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[3],
		paddingHorizontal: spacing[4],
		paddingVertical: spacing[2],
		borderTopWidth: 1,
		borderTopColor: colors.warningDivider,
		backgroundColor: colors.warningSurface,
	},
	text: { flex: 1, gap: 2 },
	title: { fontSize: fontSize.base, fontFamily: fontFamily.bold, color: colors.warningText },
	detail: { fontSize: fontSize.sm, fontFamily: fontFamily.normal, color: colors.warningText },
}))
