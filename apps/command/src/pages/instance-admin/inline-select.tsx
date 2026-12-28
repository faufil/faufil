import { useId } from 'react'

import { Select } from '@/components/ui/select'

// (mockups admin-10, admin-12) — a label and its select on one line, in a FilterBar.
export function InlineSelect({
	label,
	value,
	onChange,
	options,
}: {
	label: string
	value: string
	onChange: (value: string) => void
	options: readonly (readonly [value: string, label: string])[]
}) {
	const id = useId()
	return (
		<div className="flex items-center gap-2 text-sm">
			<label htmlFor={id} className="text-muted-foreground">
				{label}
			</label>
			<Select
				id={id}
				value={value}
				onChange={(event) => onChange(event.target.value)}
				className="w-40 text-foreground"
			>
				{options.map(([optionValue, optionLabel]) => (
					<option key={optionValue} value={optionValue}>
						{optionLabel}
					</option>
				))}
			</Select>
		</div>
	)
}
