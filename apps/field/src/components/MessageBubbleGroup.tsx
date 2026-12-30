import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useMaxBubbleWidth } from '../hooks/useMaxBubbleWidth'
import { formatLocaleTime } from '../lib/format-locale-date'
import { AVATAR_GUTTER_WIDTH_PX } from '../lib/message-bubble-width'
import type { MessageGroup, TimelineItem } from '../lib/message-timeline'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { Avatar } from './Avatar'
import { MessageAttachments } from './MessageAttachments'
import { MessageBody } from './MessageBody'
import { MessageQuote } from './MessageQuote'
import { MissingFileNotices } from './MissingFileNotice'
import { QueuedFiles, QueuedMessageFooter } from './QueuedMessageParts'
import { ReceivedGroupFooter } from './ReceivedGroupFooter'
import { ReceivedRecordFooter } from './ReceivedRecordFooter'
import { SentFooter } from './SentFooter'
import { Text } from './Text'

// From message-bubble-width.ts, which also sizes the bubble cap around it.
const AVATAR_SIZE = AVATAR_GUTTER_WIDTH_PX

// The mockup's own bubble radius, on neither `radius` scale step, so literal.
const BUBBLE_RADIUS = 16

interface Props {
	group: MessageGroup
	language: string
	onReply: (message: { id: string; text: string; author: string }) => void
	onDismissQueued: (id: string) => void
	onRetryQueued: (id: string) => void // A refused message with files
}

// One avatar/header per group of consecutive same-emitter messages.
// The footer (time, send state, "Répondre") sits on the page background below
// the bubbles. A received group's items are always confirmed `message`s (only a queued
// item is 'self'), so its footer is rendered once, for the last one. A self group keeps
// a per-bubble footer ("Envoyé" or its queued state), the time on the last bubble only.
export function MessageBubbleGroup(props: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { group, language, onReply, onDismissQueued, onRetryQueued } = props
	const { t } = useTranslation()
	const isSelf = group.senderKind === 'self'
	// The gutter is reserved even for a self group (see useMaxBubbleWidth).
	const maxBubbleWidth = useMaxBubbleWidth()
	// « Claire Vernet · Coordinateur », « Rose Amblard · Guet Pas de Bret ».
	const headerLabel = isSelf ? null : group.senderName

	const lastIndex = group.items.length - 1
	const lastItem = group.items[lastIndex]

	return (
		<View style={[styles.group, isSelf ? styles.groupSelf : styles.groupReceived]}>
			<View style={[styles.groupRow, isSelf && styles.groupRowSelf]}>
				{!isSelf && (
					<View style={styles.avatarGutter}>
						<Avatar
							name={group.senderName}
							imageUrl={group.senderImage}
							decorative // the name is in the header, read once
							size={AVATAR_SIZE}
							backgroundColor={colors.avatarSurface} // A muted warm tint, not the brand green
							textColor={colors.neutralStrong}
						/>
					</View>
				)}
				{/* A real, fixed width (not the old auto width) so the footer and
				    the bubbles align on the same known edge. */}
				<View
					style={[
						isSelf ? styles.groupColumnSelf : styles.groupColumnReceived,
						{ width: maxBubbleWidth },
					]}
				>
					{headerLabel && (
						<Text style={styles.groupHeaderName}>
							<Text>{headerLabel}</Text>
							{group.senderContext && (
								<Text style={styles.groupHeaderContext}>{` · ${group.senderContext}`}</Text>
							)}
						</Text>
					)}
					<View style={isSelf ? styles.groupBubblesSelf : styles.groupBubblesReceived}>
						{group.items.map((item, index) => (
							<MessageBubble
								key={item.id}
								item={item}
								isSelf={isSelf}
								isLastInGroup={index === lastIndex}
								author={headerLabel ?? t('field.messages.from.self')}
								language={language}
								maxBubbleWidth={maxBubbleWidth}
								onDismissQueued={onDismissQueued}
								onRetryQueued={onRetryQueued}
							/>
						))}
					</View>
					{!isSelf && (
						<ReceivedGroupFooter lastItem={lastItem} language={language} onReply={onReply} />
					)}
				</View>
			</View>
		</View>
	)
}

interface BubbleProps {
	item: TimelineItem
	isSelf: boolean
	isLastInGroup: boolean
	author: string // For the screen reader's « Photo de Robert, 10:22 »
	language: string
	maxBubbleWidth: number // The group's, shared with the column's fixed width
	onDismissQueued: (id: string) => void
	onRetryQueued: (id: string) => void
}

function MessageBubble(props: BubbleProps) {
	const styles = useStyles()
	const { item, isSelf, isLastInGroup, author, language, maxBubbleWidth } = props
	const { t } = useTranslation()
	const time = isLastInGroup ? formatLocaleTime(language, item.createdAt) : null
	const lineWidth = maxBubbleWidth - 2 * spacing[3] // The text's, inside the padding
	return (
		<View>
			<View
				testID={`message-card-${item.id}`}
				style={[
					styles.bubble,
					{ maxWidth: maxBubbleWidth },
					isSelf ? styles.bubbleSelf : styles.bubbleReceived,
					item.urgent && styles.bubbleUrgent,
				]}
			>
				{item.kind === 'message' && item.organizationPill && (
					<Text style={[styles.organizationPill, isSelf && styles.pillOnSelfBubble]}>
						{item.organizationPill}
					</Text>
				)}
				{item.kind === 'message' && item.quote && (
					<MessageQuote quote={item.quote} isSelf={isSelf} />
				)}
				{item.kind === 'message' && (
					<MessageAttachments
						attachments={item.attachments}
						author={author}
						time={formatLocaleTime(language, item.createdAt)}
						language={language}
						width={lineWidth}
						isSelf={isSelf}
					/>
				)}
				{isSelf && item.kind === 'message' && <MissingFileNotices messageId={item.id} />}
				{item.kind === 'queued' && item.files && (
					<QueuedFiles files={item.files} width={lineWidth} />
				)}
				<MessageBody // No empty line for files only; The place and mentions
					{...{ isSelf, messageId: item.id, text: item.text }}
					{...{ location: item.location, mentions: item.mentions, lineWidth }}
				/>
				{item.urgent && (
					<Text style={[styles.urgentBadge, isSelf && styles.pillOnSelfBubble]}>
						{t('field.messages.urgent')}
					</Text>
				)}
			</View>
			{/* Every footer line below lives on the page background, never inside the
			    bubble: `mutedForeground`/`red[700]` are unreadable on its `primary-500` fill. */}
			{isSelf && item.kind === 'message' && (
				<SentFooter
					messageId={item.id}
					time={isLastInGroup ? { receivedAt: item.createdAt, writtenAt: item.writtenAt } : null}
					language={language}
				/>
			)}
			{item.kind === 'message' && item.received && (
				<ReceivedRecordFooter received={item.received} />
			)}
			{isSelf && item.kind === 'queued' && (
				<QueuedMessageFooter
					item={item}
					time={time}
					onDismiss={props.onDismissQueued}
					onRetry={props.onRetryQueued}
				/>
			)}
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	group: { marginBottom: spacing[2] },
	groupSelf: { alignItems: 'flex-end' },
	groupReceived: { alignItems: 'flex-start' },
	// Avatar in a left gutter, aligned to the *bottom* of the group
	// (`flex-end`), rather than a header row sitting above the bubbles.
	groupRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing[2] },
	groupRowSelf: { alignSelf: 'flex-end' },
	avatarGutter: { alignItems: 'center', justifyContent: 'flex-end' },
	groupColumnSelf: { alignItems: 'flex-end', gap: spacing[1] },
	groupColumnReceived: { flexShrink: 1, alignItems: 'flex-start', gap: spacing[1] },
	groupHeaderName: {
		fontSize: fontSize.xs,
		fontFamily: fontFamily.semibold,
		color: colors.neutralStrong,
	},
	groupHeaderContext: { fontFamily: fontFamily.normal, color: colors.mutedForeground },
	groupBubblesSelf: { gap: spacing[1], alignItems: 'flex-end' },
	// The hand-rolled `marginLeft` this used to push bubbles clear of a
	// header row above them is gone with that header row: the avatar gutter now
	// does that job as a real layout column, not a guessed margin.
	groupBubblesReceived: { gap: spacing[1], alignItems: 'flex-start' },
	bubble: {
		borderRadius: BUBBLE_RADIUS,
		paddingHorizontal: spacing[3],
		paddingVertical: spacing[2],
		gap: spacing[1],
		// maxWidth moved to a per-render points value (MessageBubble
		// above); see message-bubble-width.ts for why a percentage here doesn't work.
	},
	// The bubble shares its wrapper with the footer line below it, and the default
	// `stretch` widened it to that line: a short last message ("Ja") grew a blank
	// tail as wide as "Envoyé · 21:35", which went away once it stopped being last.
	bubbleSelf: { backgroundColor: colors.selfBubble, alignSelf: 'flex-end' },
	bubbleReceived: {
		alignSelf: 'flex-start',
		backgroundColor: colors.card,
		borderWidth: 1,
		borderColor: colors.border,
	},
	// Urgency is a full ring around the bubble now, not a left filet — same signal,
	// without reintroducing the "alert card" look the redesign removed.
	bubbleUrgent: { borderWidth: 2, borderColor: colors.destructive },
	organizationPill: {
		fontSize: fontSize.xs,
		fontFamily: fontFamily.bold,
		color: colors.primaryStrong,
		textTransform: 'uppercase',
		alignSelf: 'flex-start',
	},
	urgentBadge: {
		fontSize: fontSize.xs,
		fontFamily: fontFamily.bold,
		color: colors.destructive,
		textTransform: 'uppercase',
		alignSelf: 'flex-start',
	},
	// The one thing that *does* stay inside a self bubble: qualifies the
	// message, not its send state, so it must stay legible on the green bubble — white
	// text on the same translucent chip the mockup itself uses for its own
	// incrustations on green. The overlay is tuned against the green bubble,
	// not a themed color (`check-field-design-system.mjs` exempts this file for it);
	// Keeps `selfBubble` green with light text in dark too (tokens.test.ts).
	pillOnSelfBubble: {
		color: colors.onSelfBubble,
		backgroundColor: 'rgba(255,255,255,0.22)',
		borderRadius: radius.sm,
		paddingHorizontal: spacing[1],
	},
}))
