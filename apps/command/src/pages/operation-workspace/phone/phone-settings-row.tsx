import { arrayMove } from '@dnd-kit/sortable'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

// A table row of Paramètres on a phone: what it is, its name, one line of
// detail, then its « ⋯ » menu. The desktop columns go into the detail line.
export function PhoneSettingsRow({
	leading,
	title,
	detail,
	trailing,
	selected,
	onClick,
}: {
	leading?: ReactNode
	title: ReactNode
	detail?: ReactNode
	trailing?: ReactNode
	selected?: boolean
	onClick?: () => void
}) {
	return (
		// biome-ignore lint/a11y/useKeyWithClickEvents: the row's ⋯ menu carries the same action
		<div
			className={cn(
				'flex min-h-14 items-center gap-3 py-2 pr-2 pl-3',
				selected && 'bg-accent',
				onClick && 'cursor-pointer',
			)}
			onClick={onClick}
		>
			{leading}
			<div className="flex min-w-0 flex-1 flex-col">
				<div className="flex min-w-0 items-center gap-2 font-medium">{title}</div>
				{detail && <div className="text-sm text-muted-foreground">{detail}</div>}
			</div>
			{trailing}
		</div>
	)
}

export interface RowMoves {
	up?: () => void
	down?: () => void
}

/**
 * The buttons that stand in for dragging a row: the whole list, in its new
 * order, as a drop would send it. No `up` on the first row, no `down` on the last.
 */
export function rowMoves(ids: string[], id: string, reorder: (ids: string[]) => void): RowMoves {
	const index = ids.indexOf(id)
	if (index === -1) return {}
	return {
		up: index > 0 ? () => reorder(arrayMove(ids, index, index - 1)) : undefined,
		down: index < ids.length - 1 ? () => reorder(arrayMove(ids, index, index + 1)) : undefined,
	}
}
