import { FileText } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { Image, TouchableOpacity, View } from 'react-native'

import { useSendProgress } from '../lib/attachment-send-progress'
import type { TimelineQueued } from '../lib/message-timeline'
import { genericFailureMessageKey } from '../lib/poi-outbox-drain'
import type { QueuedFileView } from '../lib/queued-attachment'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

const GAP = spacing[1]
const HIT_SLOP = { top: 14, bottom: 14, left: 14, right: 14 } // 44 px around a short word

// The files of a message still on the phone, read from their local copy.
export function QueuedFiles({ files, width }: { files: QueuedFileView[]; width: number }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const tile = (width - GAP) / 2
	return (
		<View style={styles.grid}>
			{files.map((file) =>
				file.mimeType === 'application/pdf' ? (
					<View key={file.id} style={styles.pdfRow}>
						<FileText size={18} color={colors.onSelfBubble} />
						<Text style={styles.pdfName} numberOfLines={1}>
							{file.name}
						</Text>
					</View>
				) : (
					<Image
						key={file.id}
						source={{ uri: file.uri }}
						style={[styles.image, { width: files.length === 1 ? width : tile, height: tile }]}
					/>
				),
			)}
		</View>
	)
}

interface FooterProps {
	item: TimelineQueued
	time: string | null
	onDismiss: (id: string) => void
	onRetry: (id: string) => void
}

// The send state under a self bubble still in the outbox: « En attente », then how far its
// files have gone, then « Envoyé » once it is the server's (a confirmed bubble replaces it).
// Refused: the reason, and for a message with files « Réessayer » and « Supprimer ».
export function QueuedMessageFooter({ item, time, onDismiss, onRetry }: FooterProps) {
	const styles = useStyles()
	const { t } = useTranslation()
	const progress = useSendProgress(item.id)
	if (item.status === 'pending') {
		const label =
			progress === null
				? t('field.messages.status.pending')
				: t('field.messages.files.sending', { percent: Math.round(progress * 100) })
		return <Text style={styles.footer}>{time ? `${label} · ${time}` : label}</Text>
	}
	const reason = t(
		item.failureMessageKey ?? genericFailureMessageKey('field.poiOutbox.failureRefused'),
	)
	const hasFiles = (item.files?.length ?? 0) > 0
	return (
		<View style={styles.row}>
			{hasFiles ? (
				<Text style={styles.failed}>{reason}</Text>
			) : (
				<TouchableOpacity
					onPress={() => onDismiss(item.id)}
					accessibilityRole="button"
					accessibilityLabel={t('field.messages.dismissFailed')}
					hitSlop={HIT_SLOP}
				>
					<Text style={styles.failed}>{reason}</Text>
				</TouchableOpacity>
			)}
			{hasFiles && (
				<>
					<TouchableOpacity
						onPress={() => onRetry(item.id)}
						accessibilityRole="button"
						hitSlop={HIT_SLOP}
					>
						<Text style={styles.action}>{t('field.messages.files.retry')}</Text>
					</TouchableOpacity>
					<TouchableOpacity
						onPress={() => onDismiss(item.id)}
						accessibilityRole="button"
						hitSlop={HIT_SLOP}
					>
						<Text style={styles.action}>{t('field.messages.files.delete')}</Text>
					</TouchableOpacity>
				</>
			)}
			{time && <Text style={styles.footer}>{time}</Text>}
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
	image: { borderRadius: radius.md, backgroundColor: colors.selfBubbleInset },
	pdfRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], maxWidth: '100%' },
	pdfName: { fontSize: fontSize.sm, color: colors.onSelfBubble, flexShrink: 1 },
	footer: { fontSize: fontSize.xs, color: colors.mutedForeground, alignSelf: 'flex-end' },
	row: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], flexWrap: 'wrap' },
	failed: { fontSize: fontSize.xs, color: colors.dangerText },
	action: {
		fontSize: fontSize.xs,
		fontFamily: fontFamily.semibold,
		color: colors.actionText,
	},
}))
