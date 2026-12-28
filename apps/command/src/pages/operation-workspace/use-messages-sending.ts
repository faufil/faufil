import type { RefObject } from 'react'

import type { AssetRow } from './dialogs'
import type { MessageDrafts } from './message-drafts'
import { useFileDrop } from './messages-composer-files'
import type { ThreadTarget } from './messages-panel-helpers'
import { sendsBackToDraft } from './storage-refused-send'
import { useMessageComposer } from './use-message-composer'
import { usePendingSends } from './use-pending-sends'

// The open fil's composer and the sends in flight, files included:
// « Annuler » and a file refused for lack of space put the send back in its fil.
export function useMessagesSending({
	operationId,
	drafts,
	target,
	canWrite,
	composerRef,
	assets,
	sendAsync,
	onSent,
}: {
	operationId: string
	drafts: MessageDrafts
	target: ThreadTarget
	canWrite: boolean
	composerRef: RefObject<HTMLTextAreaElement | null>
	assets: Array<AssetRow>
	sendAsync: Parameters<typeof usePendingSends>[0]['sendAsync']
	onSent: () => void
}) {
	const pending = usePendingSends({ operationId, sendAsync, onSent, ...sendsBackToDraft(drafts) })
	const composer = useMessageComposer({
		drafts,
		target,
		canSend: canWrite,
		composerRef,
		assetNameById: new Map(assets.map((asset) => [asset.id, asset.name])),
		sendMessage: pending.sendMessage,
	})
	const drop = useFileDrop(canWrite ? composer.threadDraft.addFiles : null)
	return { ...pending, composer, drop }
}
