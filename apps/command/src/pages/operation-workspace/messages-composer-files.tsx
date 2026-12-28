import { FileText, Paperclip, TriangleAlert, Upload, X } from 'lucide-react'
import { type ClipboardEvent, type DragEvent, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { MESSAGE_ATTACHMENT_ACCEPTED_TYPES, isImageAttachmentType } from '@faufil/domain'

import { Button } from '@/components/ui/button'

import type { DraftFile, RefusedFile } from './message-attachments'

// The paperclip: a hidden file input, images and PDF, several at once.
export function ComposerAttachButton({ onFiles }: { onFiles: (files: File[]) => void }) {
	const { t } = useTranslation()
	const inputRef = useRef<HTMLInputElement>(null)
	return (
		<>
			<Button
				type="button"
				variant="ghost"
				size="icon"
				aria-label={t('workspace.messages.files.attach')}
				onClick={() => inputRef.current?.click()}
				className="size-8 shrink-0 text-muted-foreground"
			>
				<Paperclip className="size-4" aria-hidden />
			</Button>
			<input
				ref={inputRef}
				type="file"
				multiple
				hidden
				data-testid="composer-file-input"
				accept={MESSAGE_ATTACHMENT_ACCEPTED_TYPES.join(',')}
				onChange={(event) => {
					onFiles([...(event.target.files ?? [])])
					event.target.value = ''
				}}
			/>
		</>
	)
}

function useObjectUrl(file: File): string | null {
	const [url, setUrl] = useState<string | null>(null)
	useEffect(() => {
		const objectUrl = URL.createObjectURL(file)
		setUrl(objectUrl)
		return () => URL.revokeObjectURL(objectUrl)
	}, [file])
	return url
}

function ImageChip({ file, label }: { file: File; label: string }) {
	const url = useObjectUrl(file)
	return url ? (
		<img src={url} alt={file.name} className="size-14 rounded-md object-cover" />
	) : (
		<span className="block size-14 rounded-md bg-muted" aria-label={label} />
	)
}

// « Fichiers prêts »: each file above the field, with a cross to drop it.
export function ComposerFiles({
	files,
	onRemove,
}: { files: DraftFile[]; onRemove: (id: string) => void }) {
	const { t } = useTranslation()
	if (files.length === 0) return null
	return (
		<ul className="flex flex-wrap gap-2 px-2 pt-2" aria-label={t('workspace.messages.files.ready')}>
			{files.map(({ id, file }) => {
				const removeLabel = t('workspace.messages.files.remove', { name: file.name })
				return isImageAttachmentType(file.type) ? (
					<li key={id} className="relative">
						<ImageChip file={file} label={file.name} />
						<button
							type="button"
							aria-label={removeLabel}
							onClick={() => onRemove(id)}
							className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-foreground text-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
						>
							<X className="size-3" aria-hidden />
						</button>
					</li>
				) : (
					<li key={id} className="flex h-14 items-center gap-2 rounded-md bg-muted px-3 text-sm">
						<FileText className="size-4 shrink-0" aria-hidden />
						<span className="max-w-48 truncate">{file.name}</span>
						<button
							type="button"
							aria-label={removeLabel}
							onClick={() => onRemove(id)}
							className="rounded text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
						>
							<X className="size-3.5" aria-hidden />
						</button>
					</li>
				)
			})}
		</ul>
	)
}

// « Fichier refusé »: one red line per file, with the reason, announced at once.
export function ComposerRefusals({
	refused,
	onDismiss,
}: { refused: RefusedFile[]; onDismiss: (id: string) => void }) {
	const { t } = useTranslation()
	return (
		<div role="alert" className="flex flex-col gap-1 empty:hidden">
			{refused.map((line) => (
				<p
					key={line.id}
					className="mx-1 mt-1 flex items-center gap-2 rounded-md bg-destructive/10 px-2 py-1.5 text-sm text-destructive"
				>
					<TriangleAlert className="size-4 shrink-0" aria-hidden />
					<span className="min-w-0 flex-1 truncate">
						<span className="font-semibold">{line.name}</span>
						{` : ${t(`workspace.messages.files.refused.${line.reason}`)}`}
					</span>
					<button
						type="button"
						aria-label={t('workspace.messages.files.dismiss')}
						onClick={() => onDismiss(line.id)}
						className="rounded focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
					>
						<X className="size-3.5" aria-hidden />
					</button>
				</p>
			))}
		</div>
	)
}

// What the composer needs of the fil's files; absent where nobody can join a file.
export interface ComposerAttachments {
	files: DraftFile[]
	refused: RefusedFile[]
	addFiles: (files: File[]) => void
	removeFile: (id: string) => void
	dismissRefusal: (id: string) => void
	// A file is being dragged over the conversation.
	isDropTarget: boolean
}

export function ComposerFileLists({ attachments }: { attachments?: ComposerAttachments }) {
	if (!attachments) return null
	return (
		<>
			<ComposerRefusals refused={attachments.refused} onDismiss={attachments.dismissRefusal} />
			<ComposerFiles files={attachments.files} onRemove={attachments.removeFile} />
		</>
	)
}

export function ComposerAttachSlot({ attachments }: { attachments?: ComposerAttachments }) {
	if (!attachments) return <span aria-hidden className="size-8 shrink-0" />
	return <ComposerAttachButton onFiles={attachments.addFiles} />
}

// A pasted image joins the files; pasted text stays plain text.
export function pasteFiles(event: ClipboardEvent, attachments?: ComposerAttachments) {
	const pasted = [...event.clipboardData.files]
	if (pasted.length === 0 || !attachments) return
	event.preventDefault()
	attachments.addFiles(pasted)
}

export function ComposerDropZone() {
	const { t } = useTranslation()
	return (
		<div className="p-2">
			<div className="flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-primary bg-primary-50 py-3 text-sm font-medium text-primary dark:bg-primary-900/40">
				<Upload className="size-4" aria-hidden />
				{t('workspace.messages.files.dropHere')}
			</div>
		</div>
	)
}

function carriesFiles(event: DragEvent): boolean {
	return [...(event.dataTransfer?.types ?? [])].includes('Files')
}

// A file dragged anywhere over the conversation: « Déposez pour joindre », then the drop.
export function useFileDrop(onFiles: ((files: File[]) => void) | null) {
	const [isOver, setIsOver] = useState(false)
	const depth = useRef(0)
	if (!onFiles) return { isOver: false, handlers: {} }
	return {
		isOver,
		handlers: {
			onDragEnter: (event: DragEvent) => {
				if (!carriesFiles(event)) return
				depth.current += 1
				setIsOver(true)
			},
			onDragOver: (event: DragEvent) => {
				if (carriesFiles(event)) event.preventDefault()
			},
			onDragLeave: () => {
				depth.current = Math.max(0, depth.current - 1)
				if (depth.current === 0) setIsOver(false)
			},
			onDrop: (event: DragEvent) => {
				if (!carriesFiles(event)) return
				event.preventDefault()
				depth.current = 0
				setIsOver(false)
				onFiles([...event.dataTransfer.files])
			},
		},
	}
}
