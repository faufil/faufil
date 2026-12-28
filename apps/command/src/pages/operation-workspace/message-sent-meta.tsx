import { PersonAvatar } from '@/components/person-avatar'

import { MessageMeta } from './message-meta'
import { MessageReadReceipt } from './message-read-receipt'
import { type ThreadTarget, isFromField } from './messages-panel-helpers'
import type { MessageRow } from './messages-row-types'

// The line under a sent bubble: author (another operator's), time, position, read receipt.
export function SentMeta({
	message,
	authorLabel,
	canShowReceipt,
	selectedTargetType,
}: {
	message: MessageRow
	authorLabel: string | null
	canShowReceipt: boolean
	selectedTargetType: ThreadTarget['targetType']
}) {
	return (
		<span className="flex items-center gap-1">
			{/* Another Coordination member: their photo before their name. */}
			{authorLabel ? (
				<PersonAvatar name={authorLabel} image={message.authorImage} size={20} />
			) : null}
			<span>
				<MessageMeta message={message} prefix={authorLabel ? `${authorLabel} · ` : ''} />
				{!isFromField(message) && canShowReceipt ? (
					<MessageReadReceipt messageId={message.id} targetType={selectedTargetType} />
				) : null}
			</span>
		</span>
	)
}
