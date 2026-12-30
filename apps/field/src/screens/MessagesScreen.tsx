import type { MessageAttachment } from '@faufil/domain'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDown } from 'lucide-react-native'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FlatList, RefreshControl, TouchableOpacity, View } from 'react-native'
import { ScreenTouchRoot } from '../components/HelpTip'
import { KeyboardAvoidingComposerView } from '../components/KeyboardAvoidingComposerView'
import { MessageBubbleGroup } from '../components/MessageBubbleGroup'
import { MessageChannelTabs } from '../components/MessageChannelTabs'
import { MessageComposer } from '../components/MessageComposer'
import { MessageDaySeparator } from '../components/MessageDaySeparator'
import { QueryLoadPlaceholder } from '../components/QueryLoadPlaceholder'
import { RestoredCacheNotice } from '../components/RestoredCacheNotice'
import { SoloCheckInComposerRow } from '../components/SoloCheckInComposerRow'
import { Text } from '../components/Text'
import { useAppStateActive } from '../hooks/useAppStateActive'
import type { FieldOutboxApi } from '../hooks/useFieldOutbox'
import { useFieldRealtimeEvent } from '../hooks/useFieldRealtimeEvent'
import { useFieldSession } from '../hooks/useFieldSession'
import { useMessageListScroll } from '../hooks/useMessageListScroll'
import { useReceivedMessageItems } from '../hooks/useReceivedRecords'
import { useRosterAssetNames } from '../hooks/useRosterAssetNames'
import type { SoloOutingApi } from '../hooks/useSoloOuting'
import type { LocationReading } from '../lib/location/types'
import { attachmentSummary } from '../lib/message-attachment-display'
import { channelSubtitleText } from '../lib/message-channel-subtitle'
import {
	type ChannelKind,
	availableChannels,
	messageChannel,
	organizationThreadLabel,
} from '../lib/message-channels'
import { resolveMessageTargetLabel } from '../lib/message-target-label'
import {
	type TimelineItem,
	type TimelineRenderItem,
	buildMessageTimeline,
} from '../lib/message-timeline'
import { toQueuedTimelineItem, toSentTimelineItem } from '../lib/message-timeline-items'
import { clearMessageNotification } from '../lib/notifications/message-read'
import type { MessageSendEntry } from '../lib/poi-outbox'
import { resolveQueryLoadState } from '../lib/query-load-state'
import { useTRPC } from '../lib/trpc'
import { fontFamily, fontSize, radius, shadow, spacing, themedStyles, useTheme } from '../theme'

interface Props {
	operationId: string
	// The shared field outbox (owned by MainTabs): a message sent
	// offline goes through it instead of a plain `useMutation` that would leave "Envoyer"
	// permanently disabled the moment there is no coverage (the `isPending`/`isPaused`
	// trap — see this screen's own `handleSend` below).
	outbox: FieldOutboxApi
	// The location SDK's cache (MainTabs' `tracking.lastReading`), never a
	// fresh fix, so `handleSend` attaches a position without delaying "Envoyer" on GPS.
	lastReading: LocationReading | null
	// MainTabs' `showUnavailableBanner`: the composer announces « ce message
	// partira sans position » and attaches none (the server enforces it regardless).
	isPaused: boolean
	isShown: boolean // The Messages tab is on screen (it stays mounted once visited).
	solo?: SoloOutingApi // A Check-in due while typing shows above the field.
}

// Three fixed channels (Coordinateur/Mon équipe/Tous), the open tab *is*
// the compose target, and there is still no recipient picker anywhere on this screen.
// Replaces the single fused fil this screen presented before.
export function MessagesScreen(props: Props) {
	const { operationId, outbox, lastReading, isPaused, isShown, solo } = props
	const styles = useStyles()
	const { colors } = useTheme()
	const { t, i18n } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const { session } = useFieldSession()
	const listRef = useRef<FlatList<TimelineRenderItem>>(null)

	const { data: operation } = useQuery(trpc.operation.get.queryOptions({ id: operationId }))

	const assignmentQuery = trpc.assignment.myCurrent.queryOptions(
		{ operationId },
		{ refetchInterval: 15_000 },
	)
	const { data: assignment } = useQuery(assignmentQuery)

	const messagesQuery = trpc.message.list.queryOptions(
		{ operationId, kind: 'mine' },
		{ refetchInterval: 15_000 },
	)
	const {
		data: messages,
		status: messagesStatus,
		fetchStatus: messagesFetchStatus,
		refetch: refetchMessages,
	} = useQuery(messagesQuery)

	// Decision 5 — already queried by MainTabs for the tab-bar unread dot
	// (`message.threads`); read here too for the per-tab dot and the Organization
	// pill's name, off the same cache rather than a query of its own.
	const threadsQuery = trpc.message.threads.queryOptions(
		{ operationId },
		{ refetchInterval: 15_000 },
	)
	const { data: threads } = useQuery(threadsQuery)

	const assetNames = useRosterAssetNames(operationId) // The authors' Moyens

	// Reads off the single merged field channel (mounted once in
	// MainTabs.tsx). `message.created` is audience-scoped server-side
	// (`isMessageVisibleToCaller`) before it ever reaches this
	// callback, so every event here is already one the caller may see.
	useFieldRealtimeEvent((event) => {
		if (event.type === 'message.created') {
			queryClient.invalidateQueries({ queryKey: messagesQuery.queryKey })
			queryClient.invalidateQueries({ queryKey: threadsQuery.queryKey })
		}
	})

	// pull-to-refresh: redéclenches the poll immediately instead of
	// waiting out the 15s interval.
	const [refreshing, setRefreshing] = useState(false)
	async function handleRefresh() {
		setRefreshing(true)
		try {
			await queryClient.invalidateQueries({ queryKey: messagesQuery.queryKey })
		} finally {
			setRefreshing(false)
		}
	}

	const hasActiveAssignment = assignment != null
	const channelAssignment = toChannelAssignment(assignment)
	const channels = useMemo(() => availableChannels(channelAssignment), [channelAssignment])

	// Three fixed tabs, the open one is the compose target. Falls back to
	// the first available channel whenever the chosen one stops existing (e.g. the
	// Moyen loses its Team while "Mon équipe" was open) rather than needing an effect.
	const [userSelectedChannel, setUserSelectedChannel] = useState<ChannelKind | null>(null)
	const activeChannel = resolveActiveChannel(userSelectedChannel, channels)

	const organizationName = organizationThreadLabel(threads ?? [])

	const fieldRepliesEnabled = operation?.fieldRepliesEnabled ?? true
	// A locked composer (no Moyen, or replies disabled for the Operation) has
	// no way to actually send — offering "Répondre" there would arm a
	// citation the user can never do anything with. Gate the action on the
	// same two conditions the composer itself renders below.
	const canReply = hasActiveAssignment && fieldRepliesEnabled

	const channelMessages = useMemo(
		() =>
			(messages ?? []).filter(
				(message) => messageChannel(message, channelAssignment) === activeChannel,
			),
		[messages, activeChannel, channelAssignment],
	)

	const queuedForChannel = useMemo(
		() =>
			outbox.entries.filter(
				(entry): entry is MessageSendEntry =>
					entry.kind === 'message-send' &&
					entry.operationId === operationId &&
					messageChannel(
						{
							targetType: entry.targetType,
							targetTeamId: entry.targetTeamId ?? null,
							targetAssetId: entry.targetAssetId ?? null,
						},
						channelAssignment,
					) === activeChannel,
			),
		[outbox.entries, operationId, activeChannel, channelAssignment],
	)

	const received = useReceivedMessageItems(operationId, activeChannel, channels, session?.user.id)
	const timelineItems: TimelineItem[] = useMemo(() => {
		const context = {
			selfId: session?.user.id,
			canReply,
			channelMessages,
			organizationPill:
				resolveMessageTargetLabel({ targetType: 'organization' }, { organizationName }) ??
				t('field.messages.target.organization'),
			labels: {
				self: t('field.messages.from.self'),
				pc: t('field.messages.from.pc'),
				deletedAuthor: t('field.messages.deletedAuthor'),
				nameRemoved: t('field.messages.nameRemoved'),
			},
			assetNames,
			describeFiles: (files: MessageAttachment[]) => attachmentSummary(files, t),
		}
		const sentItems: TimelineItem[] = channelMessages.map((m) => toSentTimelineItem(m, context))
		const queuedItems: TimelineItem[] = queuedForChannel.map(toQueuedTimelineItem)
		// `buildMessageTimeline` wants chronological input. Each list is sorted, but a queued
		// entry (typed offline) can predate a message the server returned since: a plain
		// concatenation would show it after messages it preceded. Merge by `createdAt`.
		return [...sentItems, ...queuedItems, ...received].sort(
			(a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
		)
	}, [
		channelMessages,
		queuedForChannel,
		received,
		session?.user.id,
		canReply,
		organizationName,
		assetNames,
		t,
	])

	const renderItems = useMemo(
		() => buildMessageTimeline(timelineItems, new Date()),
		[timelineItems],
	)

	// Read receipts recorded silently, once per message id per app session: the
	// open channel only, on screen and app in front. Read, its
	// notification goes.
	const markRead = useMutation(
		trpc.message.markRead.mutationOptions({
			onSuccess: () => {
				void queryClient.invalidateQueries({ queryKey: threadsQuery.queryKey })
			},
		}),
	)
	const markedIdsRef = useRef(new Set<string>())
	const canSeeMessages = useAppStateActive() && isShown
	// biome-ignore lint/correctness/useExhaustiveDependencies: markRead is a fresh object per render.
	useEffect(() => {
		if (!canSeeMessages) return
		for (const message of channelMessages) {
			if (message.authorId === session?.user.id) continue
			if (markedIdsRef.current.has(message.id)) continue
			markedIdsRef.current.add(message.id)
			markRead.mutate({ messageId: message.id })
			void clearMessageNotification(message.id)
		}
	}, [channelMessages, session?.user.id, canSeeMessages])

	// A citation is context only; the target always follows the
	// open tab (see `handleSend`). Only `id`/`text`, never a full `MessageRow`.
	const [replyTo, setReplyTo] = useState<{ id: string; text: string; author: string } | null>(null)

	// Channel jump, new messages, and the keyboard/composer resize: see the hook.
	const { isAtBottom, onScroll, onScrollBeginDrag, onContentSizeChange, onLayout, scrollToLatest } =
		useMessageListScroll(listRef, activeChannel)

	// `resolveQueryLoadState`, not `isPending`: offline this query pauses, and a cold
	// start with no network hung on a spinner here (messages are never persisted).
	const messagesLoadState = resolveQueryLoadState({
		status: messagesStatus,
		fetchStatus: messagesFetchStatus,
	})
	if (messagesLoadState === 'loading' || messagesLoadState === 'paused') {
		return (
			<View style={styles.container}>
				<QueryLoadPlaceholder state={messagesLoadState} onRetry={() => refetchMessages()} />
			</View>
		)
	}

	return (
		<ScreenTouchRoot style={styles.container}>
			{/* This screen reads operation.get/assignment.myCurrent (both
			    persisted) for the composer's gating context; a restored, unrefreshed
			    answer says so plainly rather than looking as current as a live one. Messages
			    themselves are never persisted (query-persistence.ts) so the list below is
			    unaffected. */}
			<RestoredCacheNotice />

			<MessageChannelTabs
				channels={channels}
				activeChannel={activeChannel}
				onSelect={setUserSelectedChannel}
				threads={threads ?? []}
				assignment={channelAssignment}
			/>
			<Text style={styles.channelSubtitle}>
				{channelSubtitleText(activeChannel, assignment, t)}
			</Text>

			{/* The list and composer share the avoiding view, so the list
			    shrinks and scrolls rather than sliding under the keyboard. */}
			<KeyboardAvoidingComposerView testID="messages-keyboard-avoiding-view">
				<View style={styles.listWrapper}>
					<FlatList
						ref={listRef}
						data={renderItems}
						keyExtractor={(item) => item.key}
						contentContainerStyle={styles.list}
						onScroll={onScroll}
						onScrollBeginDrag={onScrollBeginDrag}
						onContentSizeChange={onContentSizeChange}
						onLayout={onLayout}
						scrollEventThrottle={32}
						refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
						// One empty text per channel, not a single generic line: an
						// empty "Mon équipe" and an empty "Tous" are different facts.
						ListEmptyComponent={
							<Text style={styles.empty}>{t(`field.messages.empty.${activeChannel}`)}</Text>
						}
						renderItem={({ item }) =>
							item.type === 'day' ? (
								<MessageDaySeparator label={item.label} language={i18n.language} />
							) : (
								<MessageBubbleGroup
									group={item}
									language={i18n.language}
									onReply={setReplyTo}
									onDismissQueued={(id) => void outbox.dismiss(id)}
									onRetryQueued={(id) => void outbox.retry(id)}
								/>
							)
						}
					/>
					{!isAtBottom && (
						<TouchableOpacity
							style={styles.scrollToLatestButton}
							onPress={scrollToLatest}
							accessibilityRole="button"
							accessibilityLabel={t('field.messages.scrollToLatest')}
						>
							<ArrowDown size={16} color={colors.strongIcon} />
							<Text style={styles.scrollToLatestText}>{t('field.messages.scrollToLatest')}</Text>
						</TouchableOpacity>
					)}
				</View>

				{solo && <SoloCheckInComposerRow solo={solo} />}
				<MessageComposer
					operationId={operationId}
					assignment={channelAssignment}
					activeChannel={activeChannel}
					fieldRepliesEnabled={fieldRepliesEnabled}
					outbox={outbox}
					lastReading={lastReading}
					isPaused={isPaused}
					replyTo={replyTo}
					onClearReply={() => setReplyTo(null)}
					onSent={scrollToLatest}
				/>
			</KeyboardAvoidingComposerView>
		</ScreenTouchRoot>
	)
}

function toChannelAssignment(
	assignment: { assetId: string; teamId: string | null } | null | undefined,
): { assetId: string; teamId: string | null } | null {
	return assignment ? { assetId: assignment.assetId, teamId: assignment.teamId } : null
}

function resolveActiveChannel(
	userSelected: ChannelKind | null,
	channels: ReadonlyArray<ChannelKind>,
): ChannelKind {
	return userSelected && channels.includes(userSelected) ? userSelected : channels[0]
}

const useStyles = themedStyles((colors) => ({
	container: { flex: 1, backgroundColor: colors.background },
	channelSubtitle: {
		fontSize: fontSize.xs,
		color: colors.mutedForeground,
		textAlign: 'center',
		paddingVertical: spacing[1],
	},
	listWrapper: { flex: 1 },
	list: { padding: spacing[4], gap: spacing[2], flexGrow: 1 },
	empty: {
		flex: 1,
		textAlign: 'center',
		color: colors.mutedForeground,
		marginTop: spacing[6],
	},
	// A light pill (card + border + soft shadow), not the filled green
	// button before: "Dernier message" is a scroll shortcut, not an action that
	// deserves the same weight as "Envoyer". Height stays at the existing 44px
	// floor rather than the mockup's 34px: the touch-target minimum, kept.
	scrollToLatestButton: {
		position: 'absolute',
		bottom: spacing[3],
		alignSelf: 'center',
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[1],
		backgroundColor: colors.card,
		borderWidth: 1,
		borderColor: colors.border,
		borderRadius: radius.lg,
		paddingHorizontal: spacing[3],
		paddingVertical: spacing[2],
		minHeight: 44,
		...shadow.sm,
	},
	scrollToLatestText: {
		color: colors.strongIcon,
		fontSize: fontSize.xs,
		fontFamily: fontFamily.semibold,
	},
}))
