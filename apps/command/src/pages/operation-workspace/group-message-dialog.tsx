import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

import { COMPOSER_MAX_HEIGHT_PX, MessagesComposer } from './messages-composer'
import { clampComposerHeightPx, shouldSendOnKeyDown } from './messages-panel-helpers'

export interface GroupMessageRecipient {
	id: string
	name: string
	// Thread by thread: an Éditeur writes only to the Moyens of their Organisation.
	writable: boolean
}

// Past this many recipients, the list folds.
const FOLDED_RECIPIENTS = 5

// « Message à chacun »: the Messages composer in a small window, without
// attachments. The text goes to each writable Moyen's own thread; the others are listed
// greyed and do not count.
export function GroupMessageDialog({
	recipients,
	onSend,
	onClose,
}: {
	recipients: GroupMessageRecipient[]
	onSend: (message: { text: string; urgent: boolean }) => void
	onClose: () => void
}) {
	const { t } = useTranslation()
	const composerRef = useRef<HTMLTextAreaElement>(null)
	const [text, setText] = useState('')
	const [urgent, setUrgent] = useState(false)
	const [unfolded, setUnfolded] = useState(false)
	// Only the writable ones fold: the greyed ones stay in view from the opening, last.
	const writable = recipients.filter((r) => r.writable)
	const count = writable.length
	const folds = count > FOLDED_RECIPIENTS
	const shown = [
		...(folds && !unfolded ? writable.slice(0, FOLDED_RECIPIENTS) : writable),
		...recipients.filter((r) => !r.writable),
	]

	// biome-ignore lint/correctness/useExhaustiveDependencies: `text` is read via the DOM ref, but is exactly what should re-trigger the measurement
	useLayoutEffect(() => {
		const textarea = composerRef.current
		if (!textarea) return
		textarea.style.height = 'auto'
		textarea.style.height = `${clampComposerHeightPx(textarea.scrollHeight, COMPOSER_MAX_HEIGHT_PX)}px`
	}, [text])

	function send() {
		if (!text.trim() || count === 0) return
		onSend({ text: text.trim(), urgent })
		onClose()
	}

	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogContent className="gap-3 p-4 sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>{t('workspace.equipes.groupMessage.title', { count })}</DialogTitle>
				</DialogHeader>
				<ul className="flex flex-col gap-1 text-sm" data-testid="group-message-recipients">
					{shown.map((recipient) => (
						<li
							key={recipient.id}
							className={cn('truncate', !recipient.writable && 'text-muted-foreground')}
						>
							{recipient.name}
							{!recipient.writable && (
								<span className="ml-2 text-xs">
									{t('workspace.equipes.groupMessage.notWritable')}
								</span>
							)}
						</li>
					))}
				</ul>
				{folds && (
					<button
						type="button"
						aria-expanded={unfolded}
						className="self-start text-sm font-medium text-primary hover:underline"
						onClick={() => setUnfolded(!unfolded)}
					>
						{unfolded
							? t('workspace.equipes.groupMessage.showLess')
							: t('workspace.equipes.groupMessage.showAll', { count: count - FOLDED_RECIPIENTS })}
					</button>
				)}
				<div className="-mx-2 -mb-2">
					<MessagesComposer
						composerRef={composerRef}
						threadLabel={t('workspace.equipes.groupMessage.recipients', { count })}
						draft={text}
						onDraftChange={setText}
						urgent={urgent}
						onUrgentChange={setUrgent}
						onKeyDown={(event) => {
							if (!shouldSendOnKeyDown(event.key, event.shiftKey)) return
							event.preventDefault()
							send()
						}}
						onSend={send}
						isSending={false}
						lockedReason={null}
						sendText={t('workspace.equipes.groupMessage.send', { count })}
					/>
				</div>
			</DialogContent>
		</Dialog>
	)
}
