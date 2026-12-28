import { useTranslation } from 'react-i18next'

import { getPresenceTier } from '@/lib/presence'

import { messagePreviewText } from './message-attachments'
import { type MessageDraftMap, readDraft } from './message-drafts'
import { locationOnlyPreview } from './message-location-view'
import { type ThreadTarget, sameThreadTarget } from './messages-panel-helpers'
import { formatThreadDate } from './messages-read-helpers'
import type { AssetPositionRow, ThreadRow } from './messages-row-types'
import { formatThreadPreview } from './messages-thread-helpers'

// What one row of the thread list says, for the desktop list and the phone one.
// Another fil's draft shows as its preview line.
export function useThreadRowModel(
	thread: ThreadRow,
	selected: ThreadTarget | null,
	drafts: MessageDraftMap,
	currentUserId: string | null | undefined,
	position: AssetPositionRow | undefined,
) {
	const { t, i18n } = useTranslation()
	const target: ThreadTarget = thread
	const dateLabels = { yesterday: t('workspace.messages.yesterday'), locale: i18n.language }
	const isSelected = sameThreadTarget(selected, target)
	const draftText = isSelected ? '' : readDraft(drafts, target).text.trim()
	const last = thread.lastMessage
	// A locationName sent alone reads as its icon and name (maquette 1186, 06).
	const locationName =
		!draftText && last && locationOnlyPreview(last, t('workspace.messages.location.self'))
	const lastText = last && { ...last, text: messagePreviewText(last, t) }
	const preview = draftText
		? t('workspace.messages.draftPreview', { text: draftText })
		: locationName || formatThreadPreview(lastText, currentUserId, t('workspace.messages.you'))
	return {
		target,
		isSelected,
		label: thread.targetType === 'operation' ? t('workspace.messages.all') : thread.label,
		preview,
		previewIsLocation: !!locationName,
		date: last ? formatThreadDate(last.createdAt, dateLabels) : null,
		unread: thread.unreadCount > 0,
		tier: thread.targetType === 'asset' ? getPresenceTier(position?.lastCapturedAt) : null,
	}
}
