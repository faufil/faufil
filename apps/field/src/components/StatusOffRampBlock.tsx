import { PauseCircle } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { useAnnounceOnAppear } from '../hooks/useAnnounceOnAppear'
import { statusSurfaceColor } from '../lib/status-surface-color'
import { statusTextColor } from '../lib/status-text-color'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

interface Props {
	label: string
	color: string
	body: string
	disabled?: boolean
	actionLabelKey: 'field.asset.status.resume' | 'field.asset.status.setAvailable'
	onAction: () => void
	// Indisponible: amber, with the pause icon (maquette 03). Hors service: its own color.
	paused: boolean
}

// The Moi card's status block for the two off-ramps: the status, why it matters,
// and the one way back (« Reprendre », « Remettre disponible »). No « Changer » here.
export function StatusOffRampBlock({
	label,
	color,
	body,
	disabled,
	actionLabelKey,
	onAction,
	paused,
}: Props) {
	const styles = useStyles()
	const { scheme, colors } = useTheme()
	const { t } = useTranslation()
	// `polite`: the global banner already announced the cut on the other tabs.
	useAnnounceOnAppear(`${label}. ${body}`)
	const textColor = paused ? colors.warningText : statusTextColor(color, scheme, colors)
	const background = paused ? colors.warningSurface : statusSurfaceColor(color, scheme, colors)
	return (
		<View style={[styles.block, { backgroundColor: background }]} accessibilityLiveRegion="polite">
			<View style={styles.head} accessible accessibilityLabel={`${label}. ${body}`}>
				{paused ? (
					<PauseCircle size={24} color={colors.warningText} />
				) : (
					<View style={[styles.dot, { backgroundColor: color }]} />
				)}
				<View style={styles.text}>
					<Text style={[styles.label, { color: textColor }]}>{label}</Text>
					<Text style={[styles.body, { color: textColor }]}>{body}</Text>
				</View>
			</View>
			<TouchableOpacity
				style={[styles.action, disabled && styles.actionDisabled]}
				onPress={onAction}
				disabled={disabled}
				accessibilityRole="button"
				accessibilityState={{ disabled: !!disabled }}
			>
				<Text style={styles.actionText}>{t(actionLabelKey)}</Text>
			</TouchableOpacity>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	// Maquette 03: 14/14/12 padding, 12 px between the text and the button.
	block: {
		borderRadius: radius.lg,
		paddingTop: 14,
		paddingHorizontal: 14,
		paddingBottom: spacing[3],
		gap: spacing[3],
	},
	head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing[3] },
	dot: { width: 12, height: 12, borderRadius: 6, marginTop: 6, flexShrink: 0 },
	text: { flex: 1, gap: 2 },
	label: { fontSize: 19, fontFamily: fontFamily.bold },
	body: { fontSize: 14 },
	action: {
		minHeight: 52,
		borderRadius: spacing[3],
		backgroundColor: colors.primaryDeep,
		alignItems: 'center',
		justifyContent: 'center',
		paddingHorizontal: spacing[4],
	},
	actionDisabled: { opacity: 0.5 },
	actionText: {
		color: colors.primaryForeground,
		fontSize: fontSize.base,
		fontFamily: fontFamily.bold,
	},
}))
