import { Download, FileText, MessageSquare, MoreHorizontal, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { isImageAttachmentType } from '@faufil/domain'

import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { messageAttachmentUrl } from '@/lib/message-attachment-api'
import { cn } from '@/lib/utils'

import { DayTitle, fileName, useLegendText } from '../files-day-section'
import { type FilesDay, type MessageFileRow, fileLegend, toAttachment } from '../files-tab-helpers'
import { OpenableThumbnail } from '../message-attachment-controls'
import { formatFileSize } from '../message-attachments'
import { useMessageFilesActions } from '../message-files-context'
import { formatMessageTime } from '../messages-panel-helpers'
import { PHONE_MENU_CLASS } from './phone-menu-class'

type ShowMessage = (file: MessageFileRow) => void

// A day of the Fichiers tab on a phone: the documents in a list, the photos
// on two columns, and on each file a « ⋯ » menu (Télécharger, Voir le message, Supprimer) in
// place of the buttons the desktop shows on hover.
export function PhoneFilesDay({
	day,
	onShowMessage,
}: { day: FilesDay; onShowMessage: ShowMessage }) {
	return (
		<section className="flex flex-col gap-3">
			<DayTitle date={day.date} />
			{day.documents.length > 0 && (
				<ul className="flex flex-col gap-2">
					{day.documents.map((file) => (
						<DocumentRow key={file.id} file={file} onShowMessage={onShowMessage} />
					))}
				</ul>
			)}
			{day.images.length > 0 && (
				<ul className="grid grid-cols-2 gap-3">
					{day.images.map((file) => (
						<PhotoTile key={file.id} file={file} onShowMessage={onShowMessage} />
					))}
				</ul>
			)}
		</section>
	)
}

function DocumentRow({
	file,
	onShowMessage,
}: { file: MessageFileRow; onShowMessage: ShowMessage }) {
	const { t, i18n } = useTranslation()
	const legendText = useLegendText()
	const details = [
		'PDF',
		formatFileSize(file.size, i18n.language || 'en'),
		legendText(fileLegend(file)),
		formatMessageTime(file.sentAt, i18n.language),
	].join(' · ')
	return (
		<li className="flex items-center gap-3 rounded-xl border bg-card py-2 pr-1 pl-3">
			<span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
				<FileText className="size-5" aria-hidden />
			</span>
			<span className="min-w-0 flex-1">
				<span className="block truncate text-base font-medium">
					{fileName(file, t('workspace.messages.files.document'))}
				</span>
				<span className="block truncate text-sm text-muted-foreground">{details}</span>
			</span>
			<FileMenu file={file} onShowMessage={onShowMessage} />
		</li>
	)
}

function PhotoTile({ file, onShowMessage }: { file: MessageFileRow; onShowMessage: ShowMessage }) {
	const { i18n } = useTranslation()
	const legendText = useLegendText()
	return (
		<li className="relative flex min-w-0 flex-col gap-1">
			<OpenableThumbnail
				messageId={file.messageId}
				// A fixed 4:3 box: nothing jumps while the thumbnails load.
				attachment={{ ...toAttachment(file), width: 4, height: 3 }}
				className="w-full rounded-lg bg-muted object-cover"
			/>
			<FileMenu
				file={file}
				onShowMessage={onShowMessage}
				className="absolute top-1 right-1 bg-background/90 shadow-sm"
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

// The Admin of the Operation alone gets « Supprimer ».
function FileMenu({
	file,
	onShowMessage,
	className,
}: {
	file: MessageFileRow
	onShowMessage: ShowMessage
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
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<button
					type="button"
					aria-label={t('workspace.phone.files.menu', { name })}
					className={cn(
						'flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground',
						className,
					)}
				>
					<MoreHorizontal className="size-5" />
				</button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className={PHONE_MENU_CLASS}>
				<DropdownMenuItem asChild>
					<a href={messageAttachmentUrl(file.id, 'main')} download={file.name ?? true}>
						<Download className="size-4" />
						{t('workspace.messages.files.viewer.download')}
					</a>
				</DropdownMenuItem>
				<DropdownMenuItem onSelect={() => onShowMessage(file)}>
					<MessageSquare className="size-4" />
					{t('workspace.files.showMessageShort')}
				</DropdownMenuItem>
				{requestRemove && (
					<>
						<DropdownMenuSeparator />
						<DropdownMenuItem
							variant="destructive"
							onSelect={() => requestRemove(toAttachment(file))}
						>
							<Trash2 className="size-4" />
							{t('workspace.messages.files.removeAction')}
						</DropdownMenuItem>
					</>
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	)
}
