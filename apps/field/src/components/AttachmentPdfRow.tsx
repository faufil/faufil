import type { MessageAttachment } from '@faufil/domain'
import { FileText } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ActivityIndicator, TouchableOpacity, View } from 'react-native'

import { formatFileSize } from '../lib/message-attachment-display'
import { openPdf, useAttachmentCache } from '../lib/message-attachment-files'
import type { OpenPdfOutcome } from '../lib/open-pdf-attachment'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { AttachmentRetry } from './AttachmentRetry'
import { Text } from './Text'

interface Props {
	document: MessageAttachment
	author: string
	time: string
	language: string
	isSelf: boolean
}

type RowState = 'idle' | 'opening' | Exclude<OpenPdfOutcome, 'opened'>

// A PDF: name and size; a tap downloads it, then opens the phone's reader.
export function AttachmentPdfRow({ document, author, time, language, isSelf }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const cache = useAttachmentCache()
	const [state, setState] = useState<RowState>('idle')
	const name = document.name ?? t('field.messages.attachment.document')
	const size = formatFileSize(document.size, language)

	async function open() {
		setState('opening')
		const outcome = await openPdf(cache, document)
		setState(outcome === 'opened' ? 'idle' : outcome)
	}

	return (
		<View>
			<TouchableOpacity
				style={[styles.row, isSelf && styles.rowSelf]}
				onPress={() => void open()}
				disabled={state === 'opening'}
				accessibilityRole="button"
				accessibilityLabel={t('field.messages.attachment.pdfLabel', { name, size, author, time })}
			>
				<FileText size={24} color={isSelf ? colors.onSelfBubble : colors.primaryDeep} />
				<View style={styles.text}>
					<Text style={[styles.name, isSelf && styles.onSelf]} numberOfLines={2}>
						{name}
					</Text>
					<Text style={[styles.size, isSelf && styles.onSelf]}>{size}</Text>
				</View>
				{state === 'opening' && (
					<ActivityIndicator color={isSelf ? colors.onSelfBubble : colors.primaryDeep} />
				)}
			</TouchableOpacity>
			{(state === 'offline' || state === 'gone') && (
				<AttachmentRetry reason={state} onRetry={() => void open()} />
			)}
			{(state === 'no-reader' || state === 'failed') && (
				<Text style={styles.error} accessibilityLiveRegion="polite">
					{t(`field.messages.attachment.${state === 'no-reader' ? 'noPdfReader' : 'openFailed'}`)}
				</Text>
			)}
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	row: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[2],
		minHeight: 48,
		padding: spacing[2],
		borderRadius: radius.md,
		backgroundColor: colors.muted,
	},
	rowSelf: { backgroundColor: colors.selfBubbleFile },
	text: { flexShrink: 1, flexGrow: 1 },
	name: {
		fontSize: fontSize.sm,
		fontFamily: fontFamily.semibold,
		color: colors.foreground,
	},
	size: { fontSize: fontSize.xs, color: colors.mutedForeground },
	onSelf: { color: colors.onSelfBubble },
	error: { fontSize: fontSize.xs, color: colors.dangerText, paddingTop: spacing[1] },
}))
