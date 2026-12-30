import { MapPinPlus, X } from 'lucide-react'
import { type RefObject, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

import { locationIcon, locationLines } from './message-location-card'
import { messageLocationState } from './message-location-view'
import { MessagePlacePicker } from './message-place-picker'
import * as Files from './messages-composer-files'
import type { ComposerPlace } from './use-composer-place'

export type { ComposerPlace }
// The fil's files and refusal lines, and its place.
export type AttachProps = { place?: ComposerPlace; attachments?: Files.ComposerAttachments }

// What there is to send: text, a file or a place.
export function hasContent(draft: string, { place, attachments }: AttachProps): boolean {
	return draft.trim() !== '' || (attachments?.files.length ?? 0) > 0 || !!place?.location
}

// Above the field: the files, then the place. Beside it: the paperclip, then « Joindre un lieu ».
export function AttachedRows({ place, attachments }: AttachProps) {
	return (
		<>
			<Files.ComposerFileLists attachments={attachments} />
			<ComposerPlaceChip place={place} />
		</>
	)
}
export function AttachSlots(
	props: AttachProps & { composerRef: RefObject<HTMLTextAreaElement | null> },
) {
	return (
		<>
			<Files.ComposerAttachSlot attachments={props.attachments} />
			<ComposerPlaceButton place={props.place} composerRef={props.composerRef} />
		</>
	)
}

// « Joindre un lieu », beside the paperclip: one place per message, another one replaces it.
// The popover hands the focus back to the field when it closes.
export function ComposerPlaceButton({
	place,
	composerRef,
}: {
	place: ComposerPlace | undefined
	composerRef: RefObject<HTMLTextAreaElement | null>
}) {
	const { t } = useTranslation()
	const [open, setOpen] = useState(false)
	if (!place) return null
	const label = t('workspace.messages.place.attach')
	const pickOnMap = place.pickOnMap
	return (
		<Popover open={open} onOpenChange={setOpen}>
			<Tooltip>
				<TooltipTrigger asChild>
					<PopoverTrigger asChild>
						<Button
							type="button"
							size="icon"
							variant="ghost"
							aria-label={label}
							className={cn(
								'size-8 shrink-0 text-muted-foreground',
								(open || place.location) && 'bg-primary/15 text-primary hover:bg-primary/15',
							)}
						>
							<MapPinPlus className="size-4" aria-hidden />
						</Button>
					</PopoverTrigger>
				</TooltipTrigger>
				<TooltipContent>{label}</TooltipContent>
			</Tooltip>
			<PopoverContent
				side="top"
				align="start"
				className="w-[min(24rem,calc(100vw-1rem))] p-2"
				onCloseAutoFocus={(event) => {
					event.preventDefault()
					composerRef.current?.focus()
				}}
			>
				<MessagePlacePicker
					place={place}
					onChoose={(location) => {
						place.setLocation(location)
						setOpen(false)
						composerRef.current?.focus()
					}}
					onPickOnMap={
						pickOnMap
							? () => {
									setOpen(false)
									pickOnMap()
								}
							: undefined
					}
				/>
			</PopoverContent>
		</Popover>
	)
}

// The chosen place above the field, with a cross to remove it.
export function ComposerPlaceChip({ place }: { place: ComposerPlace | undefined }) {
	const { t, i18n } = useTranslation()
	const location = place?.location
	if (!place || !location) return null
	const state = messageLocationState(location, { pois: undefined })
	const { title, detail } = locationLines(location, state, t, i18n.language)
	const { Icon, className } = locationIcon(location)
	return (
		<div className="mx-1 mt-1 flex items-center gap-2.5 rounded-lg border bg-background px-3 py-1.5 text-sm">
			<Icon className={cn('size-5 shrink-0', className)} aria-hidden />
			<span className="flex min-w-0 flex-1 flex-col">
				<span className="truncate font-semibold">{title}</span>
				{detail && <span className="truncate text-muted-foreground">{detail}</span>}
			</span>
			<Button
				type="button"
				variant="ghost"
				size="icon"
				aria-label={t('workspace.messages.place.remove', { name: title })}
				onClick={() => place.setLocation(null)}
				className="size-7 shrink-0"
			>
				<X className="size-4" />
			</Button>
		</div>
	)
}
