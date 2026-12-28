import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { messagePreviewText } from '../lib/message-attachment-display'
import type { TimelineItem } from '../lib/message-timeline'
import { fontFamily, fontSize, spacing, themedStyles } from '../theme'
import { MessageTime } from './MessageTime'
import { Text } from './Text'
import { GENEROUS_HIT_SLOP, SHORT_TEXT_LINE } from './hit-slop'

interface Props {
	lastItem: TimelineItem
	language: string
	onReply: (message: { id: string; text: string; author: string }) => void
}

// "Répondre" sits on this footer row, once per group, and cites the group's last
// message. The time says when a late one was written.
export function ReceivedGroupFooter({ lastItem, language, onReply }: Props) {
	const styles = useStyles()
	const { t } = useTranslation()
	const canReply = lastItem.kind === 'message' && lastItem.canReply
	const replyText = lastItem.kind === 'message' ? messagePreviewText(lastItem, t) : lastItem.text
	return (
		<View style={styles.row}>
			<MessageTime
				receivedAt={lastItem.createdAt}
				writtenAt={lastItem.kind === 'message' ? lastItem.writtenAt : null}
				language={language}
				style={styles.time}
			/>
			{canReply && (
				<TouchableOpacity
					onPress={() => onReply({ id: lastItem.id, text: replyText, author: lastItem.authorName })}
					accessibilityRole="button"
					accessibilityLabel={t('field.messages.reply')}
					hitSlop={GENEROUS_HIT_SLOP}
				>
					<Text style={styles.replyAction}>{t('field.messages.reply')}</Text>
				</TouchableOpacity>
			)}
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	row: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
	time: { fontSize: fontSize.xs, color: colors.mutedForeground },
	replyAction: {
		...SHORT_TEXT_LINE,
		fontSize: fontSize.xs,
		fontFamily: fontFamily.semibold,
		color: colors.actionText,
	},
}))
