import { Search } from 'lucide-react'
import { type ReactNode, useId } from 'react'

import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { cn } from '@/lib/utils'

export type FilterChip = {
	key: string
	label: string
	count?: number
	active: boolean
	onSelect: () => void
}

export type FilterSort = {
	label: string
	value: string
	options: readonly { value: string; label: string }[]
	onChange: (value: string) => void
}

// The bar above every Administration d'instance list (mockup admin-02):
// a search field, extra selects, filter chips with their count (admin-05), and the sort on
// the right, or other controls there (`trailing`, admin-08). Each part is optional; the
// bar holds no state of its own.
export function FilterBar({
	search,
	chips,
	chipsLabel,
	selects,
	sort,
	trailing,
	className,
}: {
	search?: { value: string; onChange: (value: string) => void; placeholder: string }
	chips?: readonly FilterChip[]
	chipsLabel?: string
	selects?: ReactNode
	sort?: FilterSort
	trailing?: ReactNode
	className?: string
}) {
	const sortId = useId()
	return (
		<div className={cn('flex flex-wrap items-center gap-3', className)}>
			{search && (
				<div className="relative w-full max-w-[300px]">
					<Search
						className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
						aria-hidden
					/>
					<Input
						type="search"
						value={search.value}
						onChange={(event) => search.onChange(event.target.value)}
						placeholder={search.placeholder}
						aria-label={search.placeholder}
						className="pl-9"
					/>
				</div>
			)}
			{selects}
			{chips && chips.length > 0 && (
				// biome-ignore lint/a11y/useSemanticElements: a group of toggle buttons, not a form fieldset
				<div role="group" aria-label={chipsLabel} className="flex flex-wrap gap-2">
					{chips.map((chip) => (
						<button
							key={chip.key}
							type="button"
							aria-pressed={chip.active}
							onClick={chip.onSelect}
							className={cn(
								'inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border px-3 text-sm text-foreground hover:bg-accent',
								chip.active &&
									'border-transparent bg-secondary font-medium text-secondary-foreground',
							)}
						>
							{chip.label}
							{chip.count !== undefined && ' '}
							{chip.count !== undefined && <span className="tabular-nums">{chip.count}</span>}
						</button>
					))}
				</div>
			)}
			{sort && (
				<div className="ml-auto flex items-center gap-2 text-sm">
					<label htmlFor={sortId} className="text-muted-foreground">
						{sort.label}
					</label>
					<Select
						id={sortId}
						value={sort.value}
						onChange={(event) => sort.onChange(event.target.value)}
						className="w-40 text-foreground"
					>
						{sort.options.map((option) => (
							<option key={option.value} value={option.value}>
								{option.label}
							</option>
						))}
					</Select>
				</div>
			)}
			{trailing && <div className="ml-auto flex flex-wrap items-center gap-3">{trailing}</div>}
		</div>
	)
}
