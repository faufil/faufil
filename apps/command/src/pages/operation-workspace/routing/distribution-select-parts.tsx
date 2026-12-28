import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Select } from '@/components/ui/select'

export function withAll(selection: ReadonlySet<string>, ids: string[], checked: boolean) {
	const next = new Set(selection)
	for (const id of ids) checked ? next.add(id) : next.delete(id)
	return next
}

export function SelectAll({
	label,
	ids,
	selection,
	onChange,
}: {
	label: string
	ids: string[]
	selection: ReadonlySet<string>
	onChange: (selection: Set<string>) => void
}) {
	const count = ids.filter((id) => selection.has(id)).length
	return (
		<input
			type="checkbox"
			aria-label={label}
			className="accent-primary"
			checked={ids.length > 0 && count === ids.length}
			disabled={ids.length === 0}
			ref={(node) => {
				if (node) node.indeterminate = count > 0 && count < ids.length
			}}
			onChange={(event) => onChange(withAll(selection, ids, event.target.checked))}
		/>
	)
}

export function ColumnHeader({
	id,
	title,
	count,
	total,
	allLabel,
	onAll,
	onNone,
}: {
	id: string
	title: string
	count: number
	total: number
	allLabel: string
	onAll: () => void
	onNone: () => void
}) {
	const { t } = useTranslation()
	const link = 'text-primary hover:underline'
	return (
		<div className="flex flex-wrap items-baseline justify-between gap-2">
			<h3 id={id} className="text-base font-semibold">
				{title}
			</h3>
			<span className="flex items-baseline gap-2.5">
				<span className="text-muted-foreground" aria-live="polite">
					{t('workspace.routing.distribution.retained', { count, total })}
				</span>
				<button type="button" className={link} onClick={onAll}>
					{allLabel}
				</button>
				<button type="button" className={link} onClick={onNone}>
					{t('workspace.routing.distribution.none')}
				</button>
			</span>
		</div>
	)
}

export function FilterSelect({
	label,
	value,
	options,
	onChange,
}: {
	label: string
	value: string
	options: [value: string, label: string][]
	onChange: (value: string) => void
}) {
	const id = useId()
	return (
		<div className="flex min-w-0 flex-1 flex-col gap-1">
			<label htmlFor={id}>{label}</label>
			<Select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
				{options.map(([option, text]) => (
					<option key={option} value={option}>
						{text}
					</option>
				))}
			</Select>
		</div>
	)
}
