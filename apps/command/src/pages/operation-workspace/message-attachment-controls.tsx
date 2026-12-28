import { Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { MessageAttachment } from '@faufil/domain'

import { messageAttachmentUrl } from '@/lib/message-attachment-api'

import { useMessageFilesActions } from './message-files-context'

const FOCUS_RING = 'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'

// The box has the photo's own proportions before it loads: nothing jumps when it arrives.
export function Thumbnail({
	attachment,
	className,
}: { attachment: MessageAttachment; className: string }) {
	const { t } = useTranslation()
	const ratio =
		attachment.width && attachment.height ? `${attachment.width} / ${attachment.height}` : '4 / 3'
	return (
		<img
			src={messageAttachmentUrl(attachment.id, 'thumbnail')}
			alt={attachment.name ?? t('workspace.messages.files.image')}
			loading="lazy"
			style={{ aspectRatio: ratio }}
			className={className}
		/>
	)
}

// In the open conversation a thumbnail is a button: click or Entrée opens the viewer,
// which hands the focus back here when it closes. Elsewhere (map bubble) a plain picture.
export function OpenableThumbnail({
	messageId,
	attachment,
	className,
}: { messageId?: string; attachment: MessageAttachment; className: string }) {
	const { t } = useTranslation()
	const files = useMessageFilesActions()
	const picture = <Thumbnail attachment={attachment} className={className} />
	if (!files || !messageId) return picture
	return (
		<button
			type="button"
			aria-label={t('workspace.messages.files.open', {
				name: attachment.name ?? t('workspace.messages.files.image'),
			})}
			onClick={() => files.open(messageId, attachment.id)}
			className={`block size-full cursor-zoom-in rounded-lg ${FOCUS_RING}`}
		>
			{picture}
		</button>
	)
}

// A PDF's « Retirer », for an Admin only: shown when its row (`group/doc`) is hovered
// or holds the keyboard focus, always in the tab order.
export function RemoveDocumentButton({ attachment }: { attachment: MessageAttachment }) {
	const { t } = useTranslation()
	const requestRemove = useMessageFilesActions()?.requestRemove
	if (!requestRemove) return null
	return (
		<button
			type="button"
			aria-label={t('workspace.messages.files.remove', {
				name: attachment.name ?? t('workspace.messages.files.document'),
			})}
			onClick={() => requestRemove(attachment)}
			className={`rounded p-1 opacity-0 group-focus-within/doc:opacity-100 group-hover/doc:opacity-100 ${FOCUS_RING}`}
		>
			<Trash2 className="size-4" aria-hidden />
		</button>
	)
}
