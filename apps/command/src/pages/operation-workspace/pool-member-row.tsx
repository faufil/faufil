import { useDraggable } from '@dnd-kit/core'
import { GripVertical } from 'lucide-react'

import { PersonAvatar } from '@/components/person-avatar'
import { PresenceDot } from '@/components/presence-dot'
import { getPresenceTier } from '@/lib/presence'
import { cn } from '@/lib/utils'

import { AssignMemberButton } from './assign-person-controls'
import type { AssignPickerHandler } from './assign-picker'
import type { MemberRow } from './dialogs'

// A Member with no active Assignment anywhere — drag onto an Asset to make
// their *first* assignment (UserRow only handles *re*-assigning someone
// already attached to a different Asset, since it only renders inside an
// Asset's expanded crew list). Or « Affecter », without dragging.
export function PoolMemberRow({
	member,
	lastCapturedAt,
	assign,
}: {
	member: MemberRow
	lastCapturedAt: Date | undefined
	assign?: AssignPickerHandler | null
}) {
	const tier = getPresenceTier(lastCapturedAt)
	const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
		id: `pool-user:${member.userId}`,
		data: { type: 'user' as const, userId: member.userId, fromAssetId: null },
	})

	return (
		<div
			ref={setNodeRef}
			{...attributes}
			{...listeners}
			data-testid="pool-member-row"
			data-user-id={member.userId}
			className={cn(
				'flex cursor-grab items-center gap-2 rounded-md bg-muted px-2 py-1.5 active:cursor-grabbing',
				isDragging && 'opacity-40',
			)}
		>
			<GripVertical className="size-3.5 shrink-0 text-muted-foreground" />
			<PresenceDot tier={tier} lastCapturedAt={lastCapturedAt} />
			<PersonAvatar name={member.userName} image={member.userImage} size={24} />
			<span className="flex-1 truncate text-sm">{member.userName}</span>
			{assign && <AssignMemberButton handler={assign} memberName={member.userName} />}
		</div>
	)
}
