import { useQuery } from '@tanstack/react-query'
import { Check, MapPin, Reply } from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useTRPC } from '@/lib/trpc'

import { messageMapPoint } from '../message-reply'
import { isFromField } from '../messages-panel-helpers'
import type { MessageRow, RecipientRow } from '../messages-row-types'

// What a bubble offers on hover on the desktop, from a long press on a
// phone: « Répondre », « Voir sur la carte » and, for a Coordination message, who read it.
export function PhoneMessageMenu({
	message,
	canShowReceipts,
	onReply,
	onShowOnMap,
	onClose,
}: {
	message: MessageRow
	canShowReceipts: boolean
	onReply: ((message: MessageRow) => void) | undefined
	onShowOnMap: (message: MessageRow) => void
	onClose: () => void
}) {
	const { t } = useTranslation()
	const then = (action: (message: MessageRow) => void) => () => {
		onClose()
		action(message)
	}
	return (
		<DialogPrimitive.Root open onOpenChange={(open) => (open ? null : onClose())}>
			<DialogPrimitive.Portal>
				<DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/30" />
				<DialogPrimitive.Content
					// « Répondre » puts the focus in the field: closing must not take it back.
					onCloseAutoFocus={(event) => event.preventDefault()}
					className="fixed inset-x-0 bottom-0 z-50 flex max-h-[70dvh] flex-col overflow-y-auto rounded-t-xl bg-popover pb-[env(safe-area-inset-bottom)] text-popover-foreground shadow-lg outline-none"
				>
					<DialogPrimitive.Title className="truncate border-b px-4 py-3 text-sm text-muted-foreground">
						{message.text || message.authorName}
					</DialogPrimitive.Title>
					<DialogPrimitive.Description className="sr-only">
						{t('workspace.phone.messages.messageActions')}
					</DialogPrimitive.Description>
					{onReply ? (
						<MenuButton onClick={then(onReply)} icon={<Reply className="size-5" />}>
							{t('workspace.messages.reply')}
						</MenuButton>
					) : null}
					{messageMapPoint(message) ? (
						<MenuButton onClick={then(onShowOnMap)} icon={<MapPin className="size-5" />}>
							{t('workspace.messages.showOnMap')}
						</MenuButton>
					) : null}
					{canShowReceipts && !isFromField(message) ? <ReadBy messageId={message.id} /> : null}
				</DialogPrimitive.Content>
			</DialogPrimitive.Portal>
		</DialogPrimitive.Root>
	)
}

function MenuButton({
	onClick,
	icon,
	children,
}: { onClick: () => void; icon: ReactNode; children: ReactNode }) {
	return (
		<button
			type="button"
			onClick={onClick}
			className="flex min-h-12 items-center gap-3 px-4 text-left text-base active:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
		>
			<span aria-hidden className="text-muted-foreground">
				{icon}
			</span>
			{children}
		</button>
	)
}

function ReadBy({ messageId }: { messageId: string }) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { data: recipients } = useQuery(trpc.message.recipients.queryOptions({ messageId }))
	if (!recipients || recipients.length === 0) return null
	return (
		<section className="border-t px-4 py-3">
			<h3 className="pb-2 text-sm font-semibold">{t('workspace.phone.messages.readBy')}</h3>
			<ul className="flex flex-col gap-2 text-sm">
				{recipients.map((recipient: RecipientRow) => (
					<li key={recipient.assetId} className="flex items-center justify-between gap-2">
						<span className="truncate">{recipient.assetName}</span>
						{recipient.read ? (
							<span className="flex shrink-0 items-center gap-1">
								<Check className="size-4" aria-hidden />
								{t('workspace.messages.readReceipt.read')}
							</span>
						) : (
							<span className="shrink-0 text-muted-foreground">
								{t('workspace.messages.readReceipt.unread')}
							</span>
						)}
					</li>
				))}
			</ul>
		</section>
	)
}
