import { useQuery } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useTRPC } from '@/lib/trpc'

import type { ThreadTarget } from './messages-panel-helpers'
import type { RecipientRow } from './messages-row-types'

// "Lu par 1 Moyen sur 2" after the time of a
// Coordination message; a click opens the detail by Moyen. Only for messages
// sent from Coordination, and only to roles that may see it (an Observateur never does).
export function MessageReadReceipt({
	messageId,
	targetType,
}: {
	messageId: string
	targetType: ThreadTarget['targetType']
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { data: recipients } = useQuery(trpc.message.recipients.queryOptions({ messageId }))
	if (!recipients || recipients.length === 0) return null

	const readCount = recipients.filter((recipient: RecipientRow) => recipient.read).length
	if (targetType === 'asset') {
		const status = readCount > 0 ? 'read' : 'unread'
		return <span>{` · ${t(`workspace.messages.readReceipt.${status}`)}`}</span>
	}
	const total = recipients.length
	return (
		<>
			{' · '}
			<Popover>
				<PopoverTrigger className="rounded-sm underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
					{t('workspace.messages.readReceipt.aggregate', {
						count: readCount,
						read: readCount,
						total,
					})}
				</PopoverTrigger>
				<PopoverContent align="end" className="w-56 p-2 text-xs">
					<ul className="flex flex-col gap-1">
						{recipients.map((recipient: RecipientRow) => (
							<li key={recipient.assetId} className="flex items-center justify-between gap-2">
								<span className="truncate">{recipient.assetName}</span>
								{recipient.read ? (
									<span className="flex shrink-0 items-center gap-1">
										<Check className="size-3" />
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
				</PopoverContent>
			</Popover>
		</>
	)
}
