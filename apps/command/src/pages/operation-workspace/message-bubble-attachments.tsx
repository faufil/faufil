import { Download, FileText, ImageIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { type MessageAttachment, isImageAttachmentType } from '@faufil/domain'

import { messageAttachmentUrl } from '@/lib/message-attachment-api'

import { OpenableThumbnail, RemoveDocumentButton, Thumbnail } from './message-attachment-controls'
import { formatFileSize, imageGrid, splitAttachments } from './message-attachments'
import type { PendingSend } from './messages-optimistic-sends'

function ImageGrid({ messageId, images }: { messageId?: string; images: MessageAttachment[] }) {
	const [only] = images
	if (images.length === 1 && only) {
		return (
			<OpenableThumbnail
				messageId={messageId}
				attachment={only}
				className="max-h-64 w-full rounded-lg object-cover"
			/>
		)
	}
	const { tiles, hiddenCount } = imageGrid(images)
	return (
		<div className="grid w-64 max-w-full grid-cols-2 gap-1">
			{tiles.map((image, index) => (
				<div key={image.id} className="relative">
					<OpenableThumbnail
						messageId={messageId}
						attachment={{ ...image, width: 1, height: 1 }}
						className="size-full rounded-md object-cover"
					/>
					{hiddenCount > 0 && index === tiles.length - 1 ? (
						<span className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-md bg-black/50 font-semibold text-lg text-white">
							+{hiddenCount}
						</span>
					) : null}
				</div>
			))}
		</div>
	)
}

function DocumentRow({ attachment }: { attachment: MessageAttachment }) {
	const { t, i18n } = useTranslation()
	const size = `PDF · ${formatFileSize(attachment.size, i18n.language || 'en')}`
	return (
		<div className="group/doc flex items-center gap-2 rounded-lg bg-background/60 p-2">
			<FileText className="size-5 shrink-0" aria-hidden />
			<span className="min-w-0 flex-1">
				<span className="block truncate font-medium">{attachment.name}</span>
				<span className="block text-xs text-muted-foreground">{size}</span>
			</span>
			<a
				href={messageAttachmentUrl(attachment.id, 'main')}
				download={attachment.name ?? true}
				aria-label={t('workspace.messages.files.download', { name: attachment.name })}
				className="rounded p-1 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
			>
				<Download className="size-4" aria-hidden />
			</a>
			<RemoveDocumentButton attachment={attachment} />
		</div>
	)
}

function FileLabel({ image, text, italic }: { image: boolean; text: string; italic?: boolean }) {
	const Icon = image ? ImageIcon : FileText
	return (
		<span className="flex items-center gap-1.5 text-muted-foreground">
			<Icon className="size-4 shrink-0" aria-hidden />
			<span className={italic ? 'italic' : undefined}>{text}</span>
		</span>
	)
}

// A Message's files: photos as thumbnails, a PDF with its name, size and download,
// « Image retirée » once removed. The public link gets no name and nothing to open.
export function MessageAttachments({
	messageId,
	attachments = [],
}: { messageId?: string; attachments?: MessageAttachment[] }) {
	const { t } = useTranslation()
	if (attachments.length === 0) return null
	const hidden = attachments.filter((a) => !a.removed && a.name === null)
	const { images, documents, removed } = splitAttachments(
		attachments.filter((a) => a.name !== null || a.removed),
	)
	return (
		<div className="flex flex-col gap-1">
			{images.length > 0 ? <ImageGrid messageId={messageId} images={images} /> : null}
			{documents.map((doc) => (
				<DocumentRow key={doc.id} attachment={doc} />
			))}
			{hidden.map((file) => {
				const image = isImageAttachmentType(file.mimeType)
				const label = image ? 'workspace.messages.files.image' : 'workspace.messages.files.document'
				return <FileLabel key={file.id} image={image} text={t(label)} />
			})}
			{removed.map((file) => {
				const image = isImageAttachmentType(file.mimeType)
				const label = image ? 'imageRemoved' : 'documentRemoved'
				return (
					<FileLabel
						key={file.id}
						image={image}
						text={t(`workspace.messages.files.${label}`)}
						italic
					/>
				)
			})}
		</div>
	)
}

// The map bubble's first photo, left of the text. None on the public link (no name, no file).
export function MapBubbleThumbnail({ attachments }: { attachments?: MessageAttachment[] }) {
	const [first] = splitAttachments(attachments ?? []).images.filter((image) => image.name !== null)
	if (!first) return null
	return (
		<Thumbnail
			attachment={{ ...first, width: 1, height: 1 }}
			className="size-10 shrink-0 rounded object-cover"
		/>
	)
}

// « Envoi en cours »: the files' names and how much has gone up.
export function PendingAttachments({ pending }: { pending: PendingSend }) {
	const { t } = useTranslation()
	if (pending.files.length === 0) return null
	const percent = Math.round((pending.progress ?? 0) * 100)
	return (
		<div className="flex flex-col gap-1">
			{pending.files.map(({ id, file }) => (
				<FileLabel key={id} image={isImageAttachmentType(file.type)} text={file.name} />
			))}
			{pending.status === 'failed' ? null : (
				<span className="flex items-center gap-2 text-xs text-muted-foreground">
					<progress
						value={percent}
						max={100}
						aria-label={t('workspace.messages.files.progress')}
						className="h-1 flex-1 accent-primary"
					/>
					{`${percent} %`}
				</span>
			)}
		</div>
	)
}
