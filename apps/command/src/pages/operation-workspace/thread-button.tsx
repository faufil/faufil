import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

import type { MessageDraftMap } from './message-drafts'
import type { ThreadTarget } from './messages-panel-helpers'
import type { AssetPositionRow, ThreadRow } from './messages-row-types'
import type { ThreadNature } from './messages-thread-helpers'
import { ThreadAvatar } from './thread-avatar'
import { ThreadPreview } from './thread-preview'
import { useThreadRowModel } from './thread-row-model'

// One row of the thread list. Another fil's draft shows as its preview line.
export function ThreadButton({
	thread,
	nature,
	selected,
	onSelect,
	drafts,
	currentUserId,
	position,
}: {
	thread: ThreadRow
	nature: ThreadNature
	selected: ThreadTarget | null
	onSelect: (target: ThreadTarget) => void
	drafts: MessageDraftMap
	currentUserId: string | null | undefined
	position: AssetPositionRow | undefined
}) {
	const row = useThreadRowModel(thread, selected, drafts, currentUserId, position)
	const { target, isSelected, label, preview, previewIsLocation, unread, tier } = row
	return (
		<button
			type="button"
			onClick={() => onSelect(target)}
			className={cn(
				'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors',
				isSelected ? 'bg-accent' : 'hover:bg-muted',
			)}
		>
			<ThreadAvatar
				nature={nature}
				assetId={thread.targetAssetId}
				presenceTier={tier}
				lastCapturedAt={position?.lastCapturedAt}
			/>
			<span className="flex min-w-0 flex-1 flex-col gap-0.5 text-xs">
				<span className="flex items-center justify-between gap-1">
					<span className={cn('truncate text-sm', unread && 'font-semibold')}>{label}</span>
					{row.date && (
						<span className="shrink-0 text-[10px] text-muted-foreground">{row.date}</span>
					)}
				</span>
				{preview && <ThreadPreview text={preview} isLocation={previewIsLocation} unread={unread} />}
			</span>
			{unread && (
				<Badge className="h-4 shrink-0 justify-center rounded-full px-1.5 text-[10px]">
					{thread.unreadCount}
				</Badge>
			)}
		</button>
	)
}
