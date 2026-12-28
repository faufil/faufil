import type { TFunction } from 'i18next'
import type { RefObject } from 'react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { MapRef } from 'react-map-gl/maplibre'

import { BUBBLE_DURATION_MS, remainingBubbleMs } from '@/lib/message-bubble-queue'

import { type DrawnMarkers, MessageBubblePopup, useBubbleAnchor } from './message-bubble-anchor'
import { readDraft } from './message-drafts'
import { MessageMapBubble } from './message-map-bubble'
import { quoteForReply } from './message-reply'
import {
	type ThreadTarget,
	canWriteThread,
	resolveOwnerOrganizationId,
} from './messages-panel-helpers'
import type { MessageRow } from './messages-row-types'
import { useMessageBubbleQueue } from './use-message-bubble-queue'
import { useVisibleMessageThread } from './visible-message-thread'
import { type OperationWorkspaceValue, useOptionalOperationWorkspace } from './workspace-context'

export function threadOfMessage(message: ThreadTarget): ThreadTarget {
	const { targetType, targetOrganizationId, targetTeamId, targetAssetId } = message
	return { targetType, targetOrganizationId, targetTeamId, targetAssetId }
}

// Text click opens the fil; « Répondre », if writable, also quotes it in the draft.
function bubbleActions(
	message: MessageRow,
	workspace: OperationWorkspaceValue | null,
	assetNameById: Map<string, string>,
	close: () => void,
	t: TFunction,
): { onOpenThread?: () => void; onReply?: () => void } {
	if (!workspace) return {}
	const target = threadOfMessage(message)
	const onOpenThread = () => {
		close()
		workspace.openMessageThread(target)
	}
	const owner = resolveOwnerOrganizationId(target, workspace.teams ?? [], workspace.assets ?? [])
	if (!canWriteThread(workspace.myMessageIdentity, target, owner)) return { onOpenThread }
	const onReply = () => {
		const { drafts, setDraft } = workspace.messageDrafts
		const replyTo = quoteForReply(message, assetNameById, t)
		setDraft(target, { ...readDraft(drafts, target), replyTo })
		onOpenThread()
	}
	return { onOpenThread, onReply }
}

// The one bubble: `anchored` (a Popup above the Moyen, rendered inside the map) or `dock`.
export function useMessageMapBubble(
	{
		allMessages,
		replayActive,
		mapRef,
		viewportVersion,
		assets,
	}: {
		allMessages: MessageRow[] | undefined
		replayActive: boolean
		mapRef: RefObject<MapRef | null>
		viewportVersion: number
		assets: ReadonlyArray<{ id: string; name: string }>
	},
	markers: DrawnMarkers,
) {
	const { t } = useTranslation()
	const workspace = useOptionalOperationWorkspace()
	const visibleThread = useVisibleMessageThread()
	const queueState = useMessageBubbleQueue({ allMessages, replayActive, visibleThread })
	const { openMessage: message, bubbleQueue: queue, closeBubble } = queueState
	const assetNameById = useMemo(
		() => new Map(assets.map((asset) => [asset.id, asset.name])),
		[assets],
	)
	const authorAssetId = message?.authorAssetId ?? null
	const { placement, anchor } = useBubbleAnchor({
		open: !!message,
		authorAssetId,
		markers,
		mapRef,
		viewportVersion,
	})
	if (!message || !placement) return { ...queueState, anchored: null, dock: null }

	const close = () => closeBubble(message.id)
	const bubble = (
		<MessageMapBubble
			message={message}
			assetName={authorAssetId ? assetNameById.get(authorAssetId) : undefined}
			placement={placement}
			othersCount={queue.othersCount}
			cycle={queue.cycle}
			elapsedMs={BUBBLE_DURATION_MS - remainingBubbleMs(queue, Date.now())}
			held={queue.held}
			onHold={queueState.holdBubble}
			onRelease={queueState.releaseBubble}
			onClose={close}
			{...bubbleActions(message, workspace, assetNameById, close, t)}
		/>
	)
	if (placement === 'anchored' && anchor) {
		const anchored = (
			<MessageBubblePopup anchor={anchor} onClose={close}>
				{bubble}
			</MessageBubblePopup>
		)
		return { ...queueState, anchored, dock: null }
	}
	// Above the attribution line (bottom-left, ~18 px), never over it.
	const dock = <div className="absolute bottom-7 left-2 z-30">{bubble}</div>
	return { ...queueState, anchored: null, dock }
}
