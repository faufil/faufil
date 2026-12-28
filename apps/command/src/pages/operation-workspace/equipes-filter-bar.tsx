import { Search } from 'lucide-react'
import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

import { type StatusChip, StatusChipButton } from './equipes-status-chip'

export type { StatusChip }
export { FilterHiddenNotice } from './filter-hidden-notice'

// The text field, then one chip per status. Chips accumulate
// (a Moyen passes with any of them) and count the whole roster, so a chip never hides
// how many Moyens it would bring back. Escape in the empty field closes the zone.
export function EquipesFilterBar({
	chips,
	activeStatusIds,
	query,
	onToggleStatus,
	onQueryChange,
	compact = false,
	inputRef,
	onEscape,
}: {
	chips: StatusChip[]
	activeStatusIds: ReadonlySet<string>
	query: string
	onToggleStatus: (statusId: string) => void
	onQueryChange: (query: string) => void
	compact?: boolean // Dot + count chips on the field's 24 px row.
	inputRef?: Ref<HTMLInputElement>
	onEscape?: () => void
}) {
	const { t } = useTranslation()
	return (
		<div
			className={cn(
				'flex border-b px-3',
				compact ? 'items-center gap-1.5 py-1' : 'flex-col gap-2 py-2',
			)}
		>
			<div className={cn('relative', compact && 'min-w-0 flex-1')}>
				<Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
				<Input
					type="search"
					value={query}
					onChange={(event) => onQueryChange(event.target.value)}
					placeholder={t('workspace.equipes.filterPlaceholder')}
					aria-label={t('workspace.equipes.filterPlaceholder')}
					className={cn('pl-8 text-sm', compact ? 'h-6' : 'h-8')}
					ref={inputRef}
					onKeyDown={(event) => {
						if (event.key !== 'Escape' || query !== '' || !onEscape) return
						event.preventDefault() // Consumed: no other Escape listener acts on it.
						onEscape()
					}}
				/>
			</div>
			{chips.length > 0 && (
				<div className="flex shrink-0 flex-wrap gap-1.5">
					{chips.map((chip) => (
						<StatusChipButton
							key={chip.id}
							chip={chip}
							active={activeStatusIds.has(chip.id)}
							compact={compact}
							onToggle={() => onToggleStatus(chip.id)}
						/>
					))}
				</div>
			)}
		</div>
	)
}
