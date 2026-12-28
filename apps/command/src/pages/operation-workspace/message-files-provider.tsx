import { useMutation } from '@tanstack/react-query'
import { type ReactNode, useMemo, useRef, useState } from 'react'

import type { MessageAttachment } from '@faufil/domain'

import { useTRPC } from '@/lib/trpc'

import type { AssetRow } from './dialogs'
import {
	type MessageFilesActions,
	MessageFilesContext,
	focusAfterRemoval,
} from './message-files-context'
import { MessagePhotoViewer } from './message-photo-viewer'
import { messageMapPoint } from './message-reply'
import type { MessageRow } from './messages-row-types'
import { RemoveAttachmentDialog } from './remove-attachment-dialog'

interface MessageFilesProviderProps {
	// The open fil's messages: the viewer reads its photo from them, so a removal that
	// refetches them shows « Image retirée » in place.
	messages: MessageRow[] | undefined
	assets: AssetRow[]
	// Only an Admin of the Operation removes a file.
	canRemove: boolean
	onRemoved: () => void
	onReply?: (message: MessageRow) => void
	onShowOnMap?: (message: MessageRow) => void
	children: ReactNode
}

// The open conversation's photo viewer and file removal, shared by every bubble.
export function MessageFilesProvider({
	messages,
	assets,
	canRemove,
	onRemoved,
	onReply,
	onShowOnMap,
	children,
}: MessageFilesProviderProps) {
	const trpc = useTRPC()
	const [viewing, setViewing] = useState<{ messageId: string; attachmentId: string } | null>(null)
	const [removing, setRemoving] = useState<MessageAttachment | null>(null)
	const justRemoved = useRef(false)
	const remove = useMutation(
		trpc.message.removeAttachment.mutationOptions({
			onSuccess: () => {
				justRemoved.current = true
				setRemoving(null)
				onRemoved()
			},
		}),
	)

	// No Radix Trigger: the control that asked for the removal is remembered here.
	const removeOpener = useRef<HTMLElement | null>(null)
	const actions = useMemo<MessageFilesActions>(
		() => ({
			open: (messageId, attachmentId) => setViewing({ messageId, attachmentId }),
			requestRemove: canRemove
				? (attachment) => {
						removeOpener.current = document.activeElement as HTMLElement | null
						setRemoving(attachment)
					}
				: null,
		}),
		[canRemove],
	)
	const message = viewing ? messages?.find((row) => row.id === viewing.messageId) : undefined

	// The viewer closes itself first, then runs these.
	function withViewedMessage(action?: (message: MessageRow) => void) {
		return action && message ? () => action(message) : null
	}

	// Cancelled: back to the « Retirer » that opened it. Removed: that control is gone.
	function handleConfirmCloseAutoFocus(event: Event) {
		event.preventDefault()
		const opener = removeOpener.current
		if (!justRemoved.current && opener?.isConnected) opener.focus()
		else focusAfterRemoval()
		justRemoved.current = false
	}

	return (
		<MessageFilesContext.Provider value={actions}>
			{children}
			{viewing && message ? (
				<MessagePhotoViewer
					message={message}
					attachmentId={viewing.attachmentId}
					assetName={assets.find((asset) => asset.id === message.authorAssetId)?.name ?? null}
					actions={{
						onReply: withViewedMessage(onReply),
						onShowOnMap: messageMapPoint(message) ? withViewedMessage(onShowOnMap) : null,
					}}
					onNavigate={(attachmentId) => setViewing({ messageId: message.id, attachmentId })}
					onClose={() => setViewing(null)}
				/>
			) : null}
			<RemoveAttachmentDialog
				attachment={removing}
				onConfirm={(attachment) => remove.mutate({ attachmentId: attachment.id })}
				onClose={() => {
					setRemoving(null)
					remove.reset()
				}}
				isPending={remove.isPending}
				error={remove.error}
				onCloseAutoFocus={handleConfirmCloseAutoFocus}
			/>
		</MessageFilesContext.Provider>
	)
}
