import {
	ChevronLeft,
	ChevronRight,
	Download,
	ImageIcon,
	MapPin,
	Reply,
	Trash2,
	X,
} from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { type KeyboardEvent, type ReactNode, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { type MessageAttachment, isImageAttachmentType } from '@faufil/domain'

import { messageAttachmentUrl } from '@/lib/message-attachment-api'
import { useCompactLayout } from '@/lib/use-compact-layout'
import { cn } from '@/lib/utils'

import { focusAfterRemoval, useMessageFilesActions } from './message-files-context'
import { MessageTime } from './message-written-at'
import type { MessageRow } from './messages-row-types'
import { PinchZoom } from './phone/pinch-zoom'

// The photos to step through: those still there, and the open one once removed.
export function viewerImages(
	attachments: readonly MessageAttachment[] | undefined,
	openId: string,
): MessageAttachment[] {
	return (attachments ?? []).filter(
		(a) => isImageAttachmentType(a.mimeType) && (!a.removed || a.id === openId),
	)
}

export interface PhotoViewerActions {
	onReply: (() => void) | null
	onShowOnMap: (() => void) | null
}

const FOCUS = 'focus-visible:ring-2 focus-visible:ring-warm-25 focus-visible:outline-none'
const PILL = `inline-flex h-10 items-center gap-2 rounded-lg bg-warm-25/10 px-4 text-sm text-warm-25 hover:bg-warm-25/20 ${FOCUS}`
const HEADER = 'flex items-start justify-between gap-4 p-4'
const STAGE = 'relative flex min-h-0 flex-1 items-center justify-center'
const ROUND = `flex size-12 items-center justify-center rounded-full bg-warm-25/10 text-warm-25 hover:bg-warm-25/20 ${FOCUS}`

function Pill({ onClick, children }: { onClick: () => void; children: ReactNode }) {
	return (
		<button type="button" onClick={onClick} className={PILL}>
			{children}
		</button>
	)
}

function Picture({ image }: { image: MessageAttachment }) {
	const { t } = useTranslation()
	if (image.removed) {
		return (
			<p className="flex items-center gap-2 text-warm-25/70 italic">
				<ImageIcon className="size-5" aria-hidden />
				{t('workspace.messages.files.imageRemoved')}
			</p>
		)
	}
	return (
		<img
			src={messageAttachmentUrl(image.id, 'main')}
			alt={image.name ?? t('workspace.messages.files.image')}
			className="max-h-full max-w-full rounded-xl object-contain"
		/>
	)
}

function Toolbar({ image, actions }: { image: MessageAttachment; actions: PhotoViewerActions }) {
	const { t } = useTranslation()
	const { onReply, onShowOnMap } = actions
	const onRemove = useMessageFilesActions()?.requestRemove
	return (
		<div className="flex items-center gap-3">
			{onShowOnMap ? (
				<Pill onClick={onShowOnMap}>
					<MapPin className="size-4" aria-hidden />
					{t('workspace.messages.showOnMap')}
				</Pill>
			) : null}
			{onReply ? (
				<Pill onClick={onReply}>
					<Reply className="size-4" aria-hidden />
					{t('workspace.messages.reply')}
				</Pill>
			) : null}
			{image.removed ? null : (
				<a
					href={messageAttachmentUrl(image.id, 'main')}
					download={image.name ?? true}
					className={PILL}
				>
					<Download className="size-4" aria-hidden />
					{t('workspace.messages.files.viewer.download')}
				</a>
			)}
			{onRemove && !image.removed ? (
				<Pill onClick={() => onRemove(image)}>
					<Trash2 className="size-4" aria-hidden />
					{t('workspace.messages.files.removeAction')}
				</Pill>
			) : null}
			<DialogPrimitive.Close
				aria-label={t('common.close')}
				className={`ml-2 rounded p-1 text-warm-25 ${FOCUS}`}
			>
				<X className="size-6" aria-hidden />
			</DialogPrimitive.Close>
		</div>
	)
}

// A Message's photo full size on a dark ground: Moyen, author, time, rank and text; the
// arrows step through the Message's photos. Radix keeps the focus inside while open.
export function MessagePhotoViewer({
	message,
	attachmentId,
	assetName,
	actions,
	onNavigate,
	onClose,
}: {
	message: MessageRow
	attachmentId: string
	assetName: string | null
	actions: PhotoViewerActions
	onNavigate: (attachmentId: string) => void
	onClose: () => void
}) {
	const { t } = useTranslation()
	const compact = useCompactLayout() // A phone: no side margin, and pinch to zoom
	// No Radix Trigger: the thumbnail gets the focus back on close, unless « Répondre » or « Voir
	// sur la carte » closed it, which run once it is gone (or the trap pulls the focus back).
	const [opener] = useState(() => document.activeElement as HTMLElement | null)
	const afterClose = useRef<(() => void) | null>(null)
	const contentRef = useRef<HTMLDivElement>(null)
	const leaveThen = (action: (() => void) | null) =>
		action
			? () => {
					afterClose.current = action
					onClose()
				}
			: null
	function handleCloseAutoFocus(event: Event) {
		event.preventDefault()
		if (afterClose.current) afterClose.current()
		else if (opener?.isConnected) opener.focus()
		else focusAfterRemoval()
	}
	const images = viewerImages(message.attachments, attachmentId)
	const index = images.findIndex((image) => image.id === attachmentId)
	const image = images[index]
	if (!image) return null
	const previous = images[index - 1]
	const next = images[index + 1]
	const title = assetName ?? message.authorName ?? ''
	const author = assetName ? message.authorName : null
	const rank = { index: index + 1, count: images.length }
	const imagePosition = t('workspace.messages.files.viewer.position', rank)

	function handleKeyDown(event: KeyboardEvent) {
		const target = event.key === 'ArrowLeft' ? previous : event.key === 'ArrowRight' ? next : null
		if (!target) return
		event.preventDefault()
		onNavigate(target.id)
	}

	return (
		<DialogPrimitive.Root open onOpenChange={(open) => (open ? null : onClose())}>
			<DialogPrimitive.Portal>
				<DialogPrimitive.Content
					onKeyDown={handleKeyDown}
					// The viewer takes the first focus: the arrows work at once, no stray focus ring.
					onOpenAutoFocus={(event) => {
						event.preventDefault()
						contentRef.current?.focus()
					}}
					onCloseAutoFocus={handleCloseAutoFocus}
					ref={contentRef}
					tabIndex={-1}
					data-photo-viewer
					className="fixed inset-0 z-50 flex flex-col bg-warm-900 text-warm-25 outline-none"
				>
					<header className={cn(HEADER, compact && 'flex-col *:last:flex-wrap')}>
						<div className="min-w-0">
							<DialogPrimitive.Title className="truncate font-semibold">
								{title}
							</DialogPrimitive.Title>
							<DialogPrimitive.Description className="text-sm text-warm-25/80">
								{author ? `${author} · ` : null}
								<MessageTime receivedAt={message.createdAt} writtenAt={message.writtenAt} />
								{` · ${imagePosition}`}
							</DialogPrimitive.Description>
						</div>
						<Toolbar
							image={image}
							actions={{
								...actions,
								onReply: leaveThen(actions.onReply),
								onShowOnMap: leaveThen(actions.onShowOnMap),
							}}
						/>
					</header>
					<div className={cn(STAGE, compact ? 'px-2 py-2' : 'px-24 py-6')}>
						<PinchZoom key={image.id} enabled={compact}>
							<Picture image={image} />
						</PinchZoom>
						{previous ? (
							<button
								type="button"
								aria-label={t('workspace.messages.files.viewer.previous')}
								onClick={() => onNavigate(previous.id)}
								className={cn(ROUND, 'absolute top-1/2 left-5 -translate-y-1/2')}
							>
								<ChevronLeft className="size-6" aria-hidden />
							</button>
						) : null}
						{next ? (
							<button
								type="button"
								aria-label={t('workspace.messages.files.viewer.next')}
								onClick={() => onNavigate(next.id)}
								className={cn(ROUND, 'absolute top-1/2 right-5 -translate-y-1/2')}
							>
								<ChevronRight className="size-6" aria-hidden />
							</button>
						) : null}
					</div>
					{message.text ? (
						<p className="px-6 pb-6 text-center whitespace-pre-wrap">{message.text}</p>
					) : null}
				</DialogPrimitive.Content>
			</DialogPrimitive.Portal>
		</DialogPrimitive.Root>
	)
}
