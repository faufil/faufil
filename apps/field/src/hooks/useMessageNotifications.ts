import { useQuery } from '@tanstack/react-query'
import type { TFunction } from 'i18next'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { AppState } from 'react-native'

import { messageNotificationKey } from '@faufil/domain'
import { messagePreviewText } from '../lib/message-attachment-display'
import { ringsForMessage } from '../lib/message-notification-rule'
import { messageNotificationTitle } from '../lib/message-notification-title'
import { createNewItemTracker } from '../lib/new-items'
import { shouldSuppressNotification } from '../lib/notification-suppression'

import { displayFamilyNotification, ensureFamilyNotificationChannels } from '../lib/notifications'
import { notificationKeySeenBefore } from '../lib/notifications/shown-notification-keys'
import { useTRPC } from '../lib/trpc'
import type { MainTabParamList } from '../navigation'
import { useEvictRemovedAttachments } from './useEvictRemovedAttachments'
import { useFieldSession } from './useFieldSession'

interface Props {
	operationId: string
	// The focused bottom tab. Every Message notification routes to the Messages
	// tab, so it's suppressed while that tab is on screen (the data keeps polling).
	activeTab: keyof MainTabParamList
}

interface NotifiedMessage {
	id: string
	authorId: string | null
	authorName: string | null
	isDescending: boolean
	urgent: boolean
	text: string
	attachments?: Parameters<typeof messagePreviewText>[0]['attachments']
}

// One new Message: rings unless the rule, an earlier push or the open Messages tab says not to.
function notifyNewMessage(
	message: NotifiedMessage,
	userId: string | undefined,
	activeTab: keyof MainTabParamList,
	t: TFunction,
) {
	if (!ringsForMessage(message, userId)) return
	// The push may have rung for it already; the id lets a late one replace it.
	const id = messageNotificationKey(message.id)
	if (notificationKeySeenBefore(id)) return
	const appActive = AppState.currentState === 'active'
	if (shouldSuppressNotification(activeTab, 'Messages', appActive)) return
	// An urgent Message rings through silent mode, without waiting for the push.
	void displayFamilyNotification({
		id,
		family: message.urgent ? 'urgent' : 'message',
		title: messageNotificationTitle(message, t),
		body: messagePreviewText(message, t),
		data: { target: 'Messages' },
		badge: message.authorName ? { authorName: message.authorName } : {},
	})
}

// Lives in MainTabs, not MessagesScreen: a local notification for a new
// Message must still fire while the user is on the Map or Me tab. It tracks the merged
// fil (`message.list({ kind: 'mine' })`) with the exact queryKey/args MessagesScreen
// polls every 15s, so TanStack Query shares one cache/interval across consumers.
export function useMessageNotifications({ operationId, activeTab }: Props) {
	const trpc = useTRPC()
	const { t } = useTranslation()
	const { session } = useFieldSession()

	// Read at fire time via a ref, not as a dependency of the diffing effect
	// below — a tab switch alone must not re-run it (createNewItemTracker's
	// diff() is a one-shot "seen" ledger; re-diffing on every tab change would
	// be wasted work, not a correctness issue), while still reflecting
	// whichever tab is active the instant a poll actually lands a new item.
	const activeTabRef = useRef(activeTab)
	activeTabRef.current = activeTab

	// Channel: created once MainTabs (i.e. an active Operation session) mounts, not at
	// cold app launch/login. The permission *request* moved to MainTabs' own
	// single sequencing point (fired once, at the notifications disclosure's
	// acknowledgment); this hook no longer asks for it on its own.
	useEffect(() => {
		void ensureFamilyNotificationChannels(t)
	}, [t])

	// /Sentry FIELD-2 — `refetchIntervalInBackground: true` is a deliberate exception
	// to `installFocusManager` (App.tsx) suspending every other polling query while
	// backgrounded: a downward Message's transport is still this local notification
	// (push for Messages hasn't landed yet), so pausing this
	// poll in the background would mean a Message never reaches a backgrounded crew member
	// at all, rather than late. Safe to keep ticking: this hook only ever destructures
	// `data`, and react-query's structural sharing keeps that reference stable across an
	// unchanged response, so an identical background poll re-renders nothing (verified in
	// useMessageNotifications.test.tsx).
	const { data: messages } = useQuery(
		trpc.message.list.queryOptions(
			{ operationId, kind: 'mine' },
			{ refetchInterval: 15_000, refetchIntervalInBackground: true },
		),
	)
	useEvictRemovedAttachments(messages)
	const messageTrackerRef = useRef(createNewItemTracker<NonNullable<typeof messages>[number]>())
	useEffect(() => {
		if (!messages) return
		const newMessages = messageTrackerRef.current.diff(messages)
		for (const message of newMessages)
			notifyNewMessage(message, session?.user.id, activeTabRef.current, t)
	}, [messages, session?.user.id, t])
}
