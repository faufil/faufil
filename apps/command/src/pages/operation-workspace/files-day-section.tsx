import { Download, FileText, MessageSquare, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { isImageAttachmentType } from '@faufil/domain'

import { messageAttachmentUrl } from '@/lib/message-attachment-api'
import { cn } from '@/lib/utils'

import {
	type FileLegend,
	type FilesDay,
	type MessageFileRow,
	dayLabel,
	fileLegend,
	toAttachment,
} from './files-tab-helpers'
import { OpenableThumbnail } from './message-attachment-controls'
import { formatFileSize } from './message-attachments'
import { useMessageFilesActions } from './message-files-context'
import { formatMessageTime } from './messages-panel-helpers'

const FOCUS_RING = 'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'
const ACTION = `flex size-11 items-center justify-center rounded-md hover:bg-muted ${FOCUS_RING}`

export function useLegendText() {
	const { t } = useTranslation()
	return (legend: FileLegend) => {
		if (legend.kind === 'coordination') {
			// An author without a name (account deleted): « Coordination » alone.
			if (!legend.name) return t('workspace.files.coordination')
			return t('workspace.files.fromCoordination', { name: legend.name })
		}
		return legend.name ?? t('workspace.messages.all')
	}
}

export function fileName(file: MessageFileRow, fallback: string): string {
	return file.name ?? fallback
}

// « Voir le message », « Télécharger », « Retirer » (an Admin only), named for assistive tech.
function FileActions({
	file,
	onShowMessage,
	className,
}: {
	file: MessageFileRow
	onShowMessage: (file: MessageFileRow) => void
	className?: string
}) {
	const { t } = useTranslation()
	const requestRemove = useMessageFilesActions()?.requestRemove
	const isImage = isImageAttachmentType(file.mimeType)
	const name = fileName(
		file,
		t(isImage ? 'workspace.messages.files.image' : 'workspace.messages.files.document'),
	)
	return (
		<div className={cn('flex items-center', className)}>
			<button
				type="button"
				aria-label={t('workspace.files.showMessage', { name })}
				title={t('workspace.files.showMessageShort')}
				onClick={() => onShowMessage(file)}
				className={ACTION}
			>
				<MessageSquare className="size-5" aria-hidden />
			</button>
			<a
				href={messageAttachmentUrl(file.id, 'main')}
				download={file.name ?? true}
				aria-label={t('workspace.messages.files.download', { name })}
				title={t('workspace.messages.files.viewer.download')}
				className={ACTION}
			>
				<Download className="size-5" aria-hidden />
			</a>
			{requestRemove ? (
				<button
					type="button"
					aria-label={t('workspace.messages.files.remove', { name })}
					title={t('workspace.messages.files.removeAction')}
					onClick={() => requestRemove(toAttachment(file))}
					className={ACTION}
				>
					<Trash2 className="size-5" aria-hidden />
				</button>
			) : null}
		</div>
	)
}

function DocumentRow({
	file,
	onShowMessage,
}: { file: MessageFileRow; onShowMessage: (file: MessageFileRow) => void }) {
	const { t, i18n } = useTranslation()
	const legendText = useLegendText()
	const details = [
		'PDF',
		formatFileSize(file.size, i18n.language || 'en'),
		legendText(fileLegend(file)),
		formatMessageTime(file.sentAt, i18n.language),
	].join(' · ')
	return (
		<li className="group/file flex items-center gap-3 rounded-xl border bg-card p-3">
			<span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
				<FileText className="size-5" aria-hidden />
			</span>
			<span className="min-w-0 flex-1">
				<span className="block truncate font-medium">
					{fileName(file, t('workspace.messages.files.document'))}
				</span>
				<span className="block truncate text-sm text-muted-foreground">{details}</span>
			</span>
			{/* Always shown on a PDF row, as in the mockup; a photo shows them on hover. */}
			<FileActions file={file} onShowMessage={onShowMessage} />
		</li>
	)
}

function PhotoTile({
	file,
	onShowMessage,
}: { file: MessageFileRow; onShowMessage: (file: MessageFileRow) => void }) {
	const { i18n } = useTranslation()
	const legendText = useLegendText()
	return (
		<li className="group/file relative flex flex-col gap-1">
			<OpenableThumbnail
				messageId={file.messageId}
				// A fixed 4:3 box: nothing jumps while the thumbnails load.
				attachment={{ ...toAttachment(file), width: 4, height: 3 }}
				className="w-full rounded-lg bg-muted object-cover"
			/>
			<FileActions
				file={file}
				onShowMessage={onShowMessage}
				className="absolute top-2 right-2 rounded-lg bg-background/95 opacity-0 shadow-sm group-focus-within/file:opacity-100 group-hover/file:opacity-100"
			/>
			<span className="flex justify-between gap-2 text-sm">
				<span className="truncate font-medium">{legendText(fileLegend(file))}</span>
				<span className="shrink-0 text-muted-foreground">
					{formatMessageTime(file.sentAt, i18n.language)}
				</span>
			</span>
		</li>
	)
}

export function DayTitle({ date }: { date: Date }) {
	const { t, i18n } = useTranslation()
	const label = dayLabel(date)
	const text =
		label.kind === 'date'
			? new Intl.DateTimeFormat(i18n.language, {
					weekday: 'long',
					day: 'numeric',
					month: 'long',
				}).format(label.date)
			: t(`workspace.files.day.${label.kind}`)
	return (
		<h3 className="text-sm font-semibold text-muted-foreground first-letter:uppercase">{text}</h3>
	)
}

export function FilesDaySection({
	day,
	onShowMessage,
}: { day: FilesDay; onShowMessage: (file: MessageFileRow) => void }) {
	return (
		<section className="flex flex-col gap-3">
			<DayTitle date={day.date} />
			{day.documents.length > 0 ? (
				<ul className="flex flex-col gap-2">
					{day.documents.map((file) => (
						<DocumentRow key={file.id} file={file} onShowMessage={onShowMessage} />
					))}
				</ul>
			) : null}
			{day.images.length > 0 ? (
				<ul className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-4">
					{day.images.map((file) => (
						<PhotoTile key={file.id} file={file} onShowMessage={onShowMessage} />
					))}
				</ul>
			) : null}
		</section>
	)
}
