import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useTRPC } from '@/lib/trpc'

import type { AssetRow, TeamRow } from './dialogs'
import type { MessageDrafts } from './message-drafts'
import { showMessageOnMap } from './message-reply'
import {
	type MessageIdentity,
	type ThreadTarget,
	canWriteThread,
	resolveLockedReason,
	resolveOwnerOrganizationId,
	sameThreadTarget,
	toThreadInputFields,
} from './messages-panel-helpers'
import {
	canShowReadReceipts,
	filterMessagesByText,
	resolveCenterOnMapAssetId,
} from './messages-panel-view-helpers'
import { useLocationActions } from './messages-providers'
import type { MessageRow } from './messages-row-types'
import { resolveThreadLabel } from './messages-thread-helpers'
import { type PendingThread, toThreadTarget } from './pending-thread'
import { useSmsReceipts } from './sms-receipts'
import { useFocusPendingMessage } from './use-focus-pending-message'
import type { MapPoint } from './use-map-locate'
import { useMessagesPanelEvents } from './use-messages-panel-events'
import { useMessagesSending } from './use-messages-sending'
import { useOpenThreadRead } from './use-open-thread-read'

const ALL_TARGET: ThreadTarget = {
	targetType: 'operation',
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: null,
}

export interface MessagesPanelProps {
	operationId: string
	teams: Array<TeamRow>
	assets: Array<AssetRow>
	myMessageIdentity: MessageIdentity | null
	currentUserId: string | null | undefined
	// One draft per fil, owned by the workspace so it survives a tab change.
	drafts: MessageDrafts
	pendingThread: PendingThread | null
	onConsumePendingThread: () => void
	// One Moyen; a message's position; a place, marked where nothing stands.
	onCenterOnAsset: (assetId: string) => void
	onShowPointOnMap?: (assetId: string | null, point: MapPoint, marker?: boolean) => void
}

/** The open fil, and who holds it: the panel's state on the desktop, the address on a phone. */
export interface OpenThread {
	selected: ThreadTarget | null
	setSelected: (target: ThreadTarget) => void
	// The desktop opens « Toute l'Opération » on arrival, a phone none (nothing read unseen).
	openFirstOnArrival: boolean
}

// The Messages panel's data, shared by its desktop and phone layouts.
export function useMessagesPanel(props: MessagesPanelProps, open: OpenThread) {
	const { operationId, teams, assets, myMessageIdentity, drafts, pendingThread } = props
	const { onConsumePendingThread, onCenterOnAsset, onShowPointOnMap } = props
	const { selected, setSelected, openFirstOnArrival } = open
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()

	const [threadQuery, setThreadQuery] = useState('')
	const [inThreadQuery, setInThreadQuery] = useState('')
	const composerRef = useRef<HTMLTextAreaElement>(null)
	const focusPendingRef = useRef(false)

	const threadsQuery = trpc.message.threads.queryOptions({ operationId, unreadScope: 'ascending' })
	const { data: threads } = useQuery(threadsQuery)
	const threadList = threads ?? []

	// Cached for the map and the Équipes panel: the thread list's Fraîcheur pastille, no query added.
	const positionsQuery = trpc.position.listCurrent.queryOptions({ operationId })
	const { data: positions } = useQuery(positionsQuery)
	const positionByAssetId = new Map((positions ?? []).map((p) => [p.assetId, p] as const))

	useEffect(() => {
		if (pendingThread) {
			setSelected(toThreadTarget(pendingThread))
			onConsumePendingThread()
			focusPendingRef.current = true
			return
		}
		if (openFirstOnArrival && !selected && threads && threads.length > 0) setSelected(ALL_TARGET)
	}, [pendingThread, onConsumePendingThread, threads, selected, setSelected, openFirstOnArrival])

	const openTarget = selected ?? ALL_TARGET
	const listInput = { operationId, kind: 'target' as const, ...toThreadInputFields(openTarget) }
	const listQuery = trpc.message.list.queryOptions(listInput, { enabled: !!selected })
	const { data: messages } = useQuery(listQuery)
	useFocusPendingMessage(pendingThread, messages)

	const everythingQuery = trpc.message.list.queryOptions({ operationId, kind: 'mine' })
	const { data: everything } = useQuery(everythingQuery)
	const messageById = new Map((everything ?? []).map((message) => [message.id, message]))

	function invalidateAfterMessage() {
		queryClient.invalidateQueries({ queryKey: threadsQuery.queryKey })
		queryClient.invalidateQueries({ queryKey: everythingQuery.queryKey })
		if (selected) queryClient.invalidateQueries({ queryKey: listQuery.queryKey })
	}

	useMessagesPanelEvents(operationId, selected, invalidateAfterMessage)

	const send = useMutation(trpc.message.send.mutationOptions())
	const selectedUnreadCount = useOpenThreadRead({
		operationId,
		threads,
		selected,
		enabled: !!myMessageIdentity,
		threadsQueryKey: threadsQuery.queryKey,
	})

	const ownerOrganizationId = selected ? resolveOwnerOrganizationId(selected, teams, assets) : null
	const canWrite = !!selected && canWriteThread(myMessageIdentity, selected, ownerOrganizationId)
	const lockedReason = resolveLockedReason(
		myMessageIdentity?.role ?? null,
		myMessageIdentity?.hasActiveAssignment ?? false,
		canWrite,
	)

	useLayoutEffect(() => {
		if (!focusPendingRef.current || !canWrite) return
		focusPendingRef.current = false
		composerRef.current?.focus()
	})

	const sending = useMessagesSending({
		operationId,
		drafts,
		target: openTarget,
		canWrite,
		composerRef,
		assets,
		sendAsync: send.mutateAsync,
		onSent: invalidateAfterMessage,
	})
	const centerAssetId = resolveCenterOnMapAssetId(selected, assets)
	const smsReceipts = useSmsReceipts(operationId)

	return {
		threads: threadList,
		positionByAssetId,
		locationActions: useLocationActions(props, positionByAssetId),
		threadQuery,
		setThreadQuery,
		inThreadQuery,
		setInThreadQuery,
		messages,
		inThreadFiltered: filterMessagesByText(messages, inThreadQuery),
		messageById,
		composerRef,
		sending,
		isSending: send.isPending,
		selectedUnreadCount,
		lockedReason,
		canShowReceipts: canShowReadReceipts(myMessageIdentity),
		smsReceipts, // « SMS, via Alix Roche » under a message that came by SMS
		onReply: canWrite ? sending.composer.reply : undefined,
		onShowOnMap: (message: MessageRow) => showMessageOnMap(message, onShowPointOnMap),
		selectedLabel: selected
			? resolveThreadLabel(t('workspace.messages.all'), selected, threadList)
			: '',
		pendingForSelected: sending.pendingSends.filter(
			(entry) => !!selected && sameThreadTarget(entry.target, selected),
		),
		onCenterOnMap: centerAssetId ? () => onCenterOnAsset(centerAssetId) : null,
		invalidateAfterMessage,
	}
}

export type MessagesPanelModel = ReturnType<typeof useMessagesPanel>
