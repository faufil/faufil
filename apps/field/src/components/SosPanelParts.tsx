import type { TFunction } from 'i18next'
import { Check, Siren, TriangleAlert, UserCheck, X } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { ActivityIndicator, TouchableOpacity, View } from 'react-native'

import { formatClockTime } from '../lib/format-clock-time'
import type { SosPanel, SosPanelRow } from '../lib/sos-panel'
import { fontFamily, fontSize, spacing, themedStyles, useTheme } from '../theme'
import { SendChannelIcon } from './SendChannelIcon'
import { Text } from './Text'

// The pieces of the SOS panel (SosBanner.tsx): its head, a row per channel, a button.

const HEAD_ICONS = {
	blocked: TriangleAlert,
	received: Check,
	acknowledged: UserCheck,
	refused: Siren,
} as const

export function sosHeadText(panel: SosPanel, t: TFunction, language: string): [string, string] {
	switch (panel.head) {
		case 'pending': {
			const sending = t(`field.sends.sending.${panel.channel}`)
			const { attempt } = panel
			const body = attempt ? t('field.sos.pendingAttempt', { sending, attempt }) : sending
			return [t('field.sos.pendingTitle'), body]
		}
		case 'blocked':
			return [t('field.sos.blockedTitle'), t('field.sos.blockedBody')]
		case 'received': {
			const time = panel.receivedAt && formatClockTime(new Date(panel.receivedAt), language)
			const title = time ? t('field.sos.receivedAtTitle', { time }) : t('field.sos.sentTitle')
			return [title, t('field.sos.sentBody')]
		}
		case 'acknowledged': {
			const by = panel.by
			const body = by
				? t('field.sos.acknowledgedByBody', { name: by })
				: t('field.sos.acknowledgedBody')
			return [t('field.sos.acknowledgedTitle'), body]
		}
		case 'refused':
			return [t('field.sos.refusedTitle'), t('field.sos.refusedBody')]
	}
}

// Red until the server confirmed, then green. The text says the state: never the color alone.
export function SosPanelHead({
	panel,
	title,
	body,
}: { panel: SosPanel; title: string; body: string }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const HeadIcon = panel.head === 'pending' ? null : HEAD_ICONS[panel.head]
	return (
		<View
			style={[styles.head, panel.tone === 'success' && styles.headSuccess]}
			accessibilityRole="alert"
			accessibilityLiveRegion="assertive"
			testID={`sos-head-${panel.head}`}
		>
			{HeadIcon ? (
				<HeadIcon size={30} color={colors.destructiveForeground} />
			) : (
				<ActivityIndicator size="large" color={colors.destructiveForeground} />
			)}
			<View style={styles.text}>
				<Text style={styles.title}>{title}</Text>
				<Text style={styles.body}>{body}</Text>
			</View>
		</View>
	)
}

export function SosChannelRow({ row }: { row: SosPanelRow }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const received = row.state === 'received'
	return (
		<View style={styles.row} testID={`sos-row-${row.channel}-${row.state}`}>
			<SendChannelIcon channel={row.via} size={36} />
			<View style={styles.text}>
				<Text style={styles.rowTitle}>
					{t(received ? 'field.sos.rowReceived' : 'field.sos.rowInternet')}
				</Text>
				{!received && <Text style={styles.rowDetail}>{t(`field.sends.via.${row.via}`)}</Text>}
			</View>
			{row.state === 'sending' && <ActivityIndicator color={colors.dangerText} />}
			{row.state === 'down' && <X size={24} color={colors.mutedIcon} />}
			{received && <Check size={24} color={colors.primaryStrong} />}
		</View>
	)
}

export function SosAction({
	label,
	testID,
	onPress,
}: { label: string; testID: string; onPress: () => void }) {
	const styles = useStyles()
	return (
		<TouchableOpacity
			onPress={onPress}
			accessibilityRole="button"
			testID={testID}
			style={styles.action}
		>
			<Text style={styles.actionLabel}>{label}</Text>
		</TouchableOpacity>
	)
}

const useStyles = themedStyles((colors) => ({
	head: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[4],
		backgroundColor: colors.sosPanelFill,
		paddingVertical: spacing[4],
		paddingHorizontal: spacing[5],
		borderTopLeftRadius: 20,
		borderTopRightRadius: 20,
	},
	headSuccess: { backgroundColor: colors.successFill },
	text: { flex: 1, gap: 2 },
	title: {
		fontSize: fontSize.xl,
		fontFamily: fontFamily.heading.bold,
		color: colors.destructiveForeground,
	},
	body: {
		fontSize: fontSize.base,
		fontFamily: fontFamily.normal,
		color: colors.destructiveForeground,
	},
	row: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[3],
		paddingVertical: spacing[3],
		borderBottomWidth: 1,
		borderBottomColor: colors.border,
	},
	rowTitle: { fontSize: fontSize.base, fontFamily: fontFamily.semibold, color: colors.foreground },
	rowDetail: { fontSize: fontSize.sm, fontFamily: fontFamily.normal, color: colors.mutedText },
	action: {
		flex: 1,
		minHeight: 48,
		alignItems: 'center',
		justifyContent: 'center',
		borderRadius: 12,
		borderWidth: 1,
		borderColor: colors.inputBorder,
	},
	actionLabel: {
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
		color: colors.foreground,
	},
}))
