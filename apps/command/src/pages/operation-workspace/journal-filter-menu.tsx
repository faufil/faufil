import { ListFilter } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

import type { JournalFilterState } from './journal-filter'
import { JournalFilterFields } from './journal-filter-fields'

// One line per axis, all combined by `toLogEntryFilter` (AND across axes, OR
// within a checkbox list — same semantics as `buildFilterCondition`'s SQL). Left open
// via `Popover` rather than `DropdownMenu`: several checkboxes need ticking in one visit,
// which a menu that closes on select would fight.
export function JournalFilterMenu({
	state,
	onChange,
	activeAxes,
	onReset,
	resettable,
}: {
	state: JournalFilterState
	onChange: (next: JournalFilterState) => void
	activeAxes: number
	// The same full reset as the empty-state's own Réinitialiser (clears the
	// search box as well as the four filter axes): two Reset buttons that leave the
	// panel in different "unfiltered" states would be worse than one.
	onReset: () => void
	resettable: boolean
}) {
	const { t } = useTranslation()

	return (
		<Popover>
			<PopoverTrigger asChild>
				<Button variant="outline" size="sm" className="px-2">
					<ListFilter className="size-3.5" />
					{t('workspace.journal.filter.button')}
					{activeAxes > 0 && (
						<Badge variant="secondary" className="px-1.5 py-0 tabular-nums">
							{activeAxes}
						</Badge>
					)}
				</Button>
			</PopoverTrigger>
			<PopoverContent align="start" className="flex w-72 flex-col gap-3">
				<JournalFilterFields state={state} onChange={onChange} />

				<div className="flex justify-end border-t pt-2">
					<Button variant="ghost" size="sm" disabled={!resettable} onClick={onReset}>
						{t('workspace.journal.filter.reset')}
					</Button>
				</div>
			</PopoverContent>
		</Popover>
	)
}
