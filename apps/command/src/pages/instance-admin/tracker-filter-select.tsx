import { useId } from 'react'

import { Select } from '@/components/ui/select'

// One of the Terrain list's Organisation and Opération filters: a label, then « Toutes » and
// the names present in the list.
export function TrackerFilterSelect({
	label,
	value,
	allLabel,
	options,
	onChange,
}: {
	label: string
	value: string | undefined
	allLabel: string
	options: { id: string; name: string }[]
	onChange: (value: string | undefined) => void
}) {
	const id = useId()
	return (
		<div className="flex items-center gap-2 text-sm">
			<label htmlFor={id} className="text-muted-foreground">
				{label}
			</label>
			<Select
				id={id}
				value={value ?? ''}
				onChange={(event) => onChange(event.target.value || undefined)}
				className="w-44 text-foreground"
			>
				<option value="">{allLabel}</option>
				{options.map((option) => (
					<option key={option.id} value={option.id}>
						{option.name}
					</option>
				))}
			</Select>
		</div>
	)
}
