import { ChevronDown, MessageSquare } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { CrewAvatars, type CrewMember } from '@/components/person-avatar'
import { Button } from '@/components/ui/button'
import { useCanHover } from '@/lib/use-can-hover'
import { cn } from '@/lib/utils'

import { AssetRowActions } from './asset-row-actions'
import { AssetRowEditActions } from './asset-row-edit-actions'
import type { AssetRowItemProps } from './asset-row-item'

// The end of a Moyen card's line 1, before the chevron, outside edit mode: one slot holds the crew photos at rest and Localiser and « … »
// on hover, focus or while the menu is open, with no fill of their own. The photos keep their
// room while hidden and the slot never shrinks under the actions' width, so the name does not
// move and line 2 is never covered. A screen without hover keeps « … » next to the photos.
export function AssetRowLineSlot(props: AssetRowItemProps & { crew: CrewMember[] }) {
	const canHover = useCanHover()
	const photos = !props.presentation.expanded && <CrewAvatars crew={props.crew} />
	if (!canHover)
		return (
			<span className="flex shrink-0 items-center gap-1" data-testid="asset-row-line-slot">
				{photos}
				<AssetRowActions {...props} touch />
			</span>
		)
	// Opacity rather than visibility: hidden actions stay reachable by Tab.
	const shown = cn(
		'group-hover/row:pointer-events-auto group-hover/row:opacity-100',
		'group-focus-within/row:pointer-events-auto group-focus-within/row:opacity-100',
		'group-has-[[data-state=open]]/slot:pointer-events-auto group-has-[[data-state=open]]/slot:opacity-100',
	)
	return (
		<span
			className="group/slot relative flex min-w-[50px] shrink-0 items-center justify-end"
			data-testid="asset-row-line-slot"
		>
			{photos && (
				<span
					className={cn(
						'flex',
						'group-hover/row:invisible group-focus-within/row:invisible group-has-[[data-state=open]]/slot:invisible',
					)}
				>
					{photos}
				</span>
			)}
			<span
				className={cn(
					'pointer-events-none absolute inset-y-0 right-0 flex items-center justify-end gap-0.5 opacity-0',
					shown,
				)}
				data-testid="asset-row-hover-actions"
			>
				<AssetRowActions {...props} />
			</span>
		</span>
	)
}

// Unread messages in the Moyen's fil, after its name. Stays visible on hover, before the actions.
export function UnreadBadge({ count }: { count: number }) {
	const { t } = useTranslation()
	if (count <= 0) return null
	return (
		<span
			data-testid="asset-row-unread"
			aria-label={t('workspace.compact.unread', { count })}
			title={t('workspace.compact.unread', { count })}
			className="flex h-[18px] shrink-0 items-center gap-0.5 rounded-full bg-foreground px-1.5 font-semibold text-[11px] text-background"
		>
			<MessageSquare aria-hidden className="size-3" />
			{count}
		</span>
	)
}

type AssignmentRow = AssetRowItemProps['asset']['crew'][number]

function crewMembers(crew: AssignmentRow[]): CrewMember[] {
	return crew.flatMap(({ userId, userName, userImage }) =>
		userId ? [{ id: userId, name: userName, image: userImage }] : [],
	)
}

// Line 1 of a Moyen card: name, unread messages, then one slot for the crew photos or, on
// hover and focus, Localiser and « … », then the chevron. Editing: the edit actions last.
export function AssetRowFirstLine(props: AssetRowItemProps) {
	const { t } = useTranslation()
	const { row, crew, unreadMessages = 0 } = props.asset
	const { editMode, expanded } = props.presentation
	return (
		<div className="flex items-center gap-1.5 text-sm">
			<span className="flex-1 truncate font-medium" title={row.name}>
				{row.name}
			</span>
			{!editMode && <UnreadBadge count={unreadMessages} />}
			{!editMode && <AssetRowLineSlot {...props} crew={crewMembers(crew)} />}
			{crew.length > 0 && (
				<Button
					variant="ghost"
					size="icon-xs"
					className="shrink-0 text-muted-foreground"
					aria-label={t('workspace.equipes.expandCrew')}
					onClick={(event) => {
						event.stopPropagation()
						props.handlers.onToggleExpand()
					}}
				>
					<ChevronDown className={cn('transition-transform', expanded && 'rotate-180')} />
				</Button>
			)}
			{editMode && <AssetRowEditActions {...props} />}
		</div>
	)
}
