import {
	Check,
	CircleDot,
	Clock,
	Footprints,
	MapPin,
	MessageSquare,
	Route,
	Siren,
	Users,
	X,
} from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { ActivityIndicator, Modal, ScrollView, View } from 'react-native'

import { formatClockTime } from '../lib/format-clock-time'
import type { SendRow } from '../lib/sends'
import { fontFamily, fontSize, spacing, themedStyles, useTheme } from '../theme'
import { BackHeader } from './BackHeader'
import { SendChannelIcon } from './SendChannelIcon'
import { Text } from './Text'

const KIND_ICONS: Record<SendRow['kind'], typeof Check> = {
	'poi-create': MapPin,
	'asset-set-status': CircleDot,
	'poi-mark-arrived': MapPin,
	'poi-acknowledge': MapPin,
	'poi-unassign': MapPin,
	'poi-self-assign': MapPin,
	'message-send': MessageSquare,
	'sos-raise': Siren,
	'solo-check-in': Footprints,
	'solo-end': Footprints,
	'solo-extend': Footprints,
	'tour-advance': Route,
	'records-deposit': Users,
}

const ROW_STATUS_KEYS = {
	sending: 'field.sends.rowSending',
	waiting: 'field.sends.rowWaiting',
	failed: 'field.sends.rowFailed',
} as const

interface Props {
	visible: boolean
	onClose: () => void
	internet: 'wifi' | 'cellular' | 'offline'
	serverDown: boolean
	rows: SendRow[]
}

// « Envois »: each way to send that is set up, then every send in flight, waiting, or
// received by the server in the last 24 h. Internet only for now; SMS, beacon and satellite
// add their row here when they ship.
export function SendsSheet({ visible, onClose, internet, serverDown, rows }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t, i18n } = useTranslation()
	const internetDown = internet === 'offline' || serverDown
	// The channel, then the time, as « Reçu par la balise à 15:05 ». A send the server
	// answered while the phone read no network went through an unknown way: time only.
	const rowStatus = (row: SendRow) =>
		row.state === 'received'
			? t(`field.sends.rowReceivedBy.${row.channel}`, {
					time: formatClockTime(new Date(row.at), i18n.language),
				})
			: t(
					row.state === 'waiting' && serverDown
						? 'field.sends.rowWaitingServer'
						: ROW_STATUS_KEYS[row.state],
				)
	return (
		<Modal visible={visible} animationType="slide" onRequestClose={onClose}>
			<View style={styles.page} testID="sends-sheet">
				<BackHeader
					label={t('field.sends.title')}
					accessibilityLabel={t('field.sends.title')}
					onPress={onClose}
				/>
				<ScrollView contentContainerStyle={styles.content}>
					<Text style={styles.section}>{t('field.sends.channels')}</Text>
					<View style={styles.card}>
						<View style={styles.row}>
							<SendChannelIcon channel={internet} size={36} />
							<View style={styles.text}>
								<Text style={styles.title}>{t('field.sends.internet')}</Text>
								<Text style={styles.detail}>
									{serverDown ? t('field.sends.serverDown') : t(`field.sends.via.${internet}`)}
								</Text>
							</View>
							{internetDown ? (
								<X size={22} color={colors.mutedIcon} />
							) : (
								<Check size={22} color={colors.primaryStrong} />
							)}
						</View>
					</View>
					<Text style={styles.section}>{t('field.sends.recent')}</Text>
					<View style={styles.card}>
						{rows.length === 0 && (
							<Text style={[styles.detail, styles.row]}>{t('field.sends.none')}</Text>
						)}
						{rows.map((row, index) => {
							const Icon = KIND_ICONS[row.kind]
							return (
								<View
									key={row.id}
									style={[styles.row, index > 0 && styles.divided]}
									testID={`send-row-${row.state}`}
								>
									<Icon size={22} color={colors.mutedIcon} />
									<View style={styles.text}>
										<Text style={styles.title} numberOfLines={1}>
											{row.text
												? t('field.sends.quoted', { text: row.text })
												: t(`field.sends.kind.${row.kind}`)}
										</Text>
										<Text style={styles.detail}>{rowStatus(row)}</Text>
									</View>
									{row.state === 'sending' && <ActivityIndicator color={colors.mutedIcon} />}
									{row.state === 'waiting' && <Clock size={22} color={colors.mutedIcon} />}
									{row.state === 'failed' && <X size={22} color={colors.dangerText} />}
									{row.state === 'received' && <Check size={22} color={colors.primaryStrong} />}
								</View>
							)
						})}
					</View>
				</ScrollView>
			</View>
		</Modal>
	)
}

const useStyles = themedStyles((colors) => ({
	page: { flex: 1, backgroundColor: colors.background },
	content: { padding: spacing[4], gap: spacing[2] },
	section: {
		fontSize: fontSize.sm,
		fontFamily: fontFamily.semibold,
		color: colors.mutedText,
		marginTop: spacing[2],
	},
	card: {
		borderRadius: 14,
		borderWidth: 1,
		borderColor: colors.border,
		backgroundColor: colors.card,
	},
	row: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[3],
		padding: spacing[4],
		minHeight: 64,
	},
	divided: { borderTopWidth: 1, borderTopColor: colors.border },
	text: { flex: 1, gap: 2 },
	title: { fontSize: fontSize.base, fontFamily: fontFamily.semibold, color: colors.foreground },
	detail: { fontSize: fontSize.sm, fontFamily: fontFamily.normal, color: colors.mutedText },
}))
