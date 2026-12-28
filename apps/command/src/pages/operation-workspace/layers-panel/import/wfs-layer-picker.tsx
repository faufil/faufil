import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { FormField } from '@/components/form-field'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

export interface WfsLayerOption {
	name: string
	title: string
}

// The layer of a WFS: a filterable list, one row per layer (title, then the
// technical name in small), instead of a name to type. Without a list (the inspection of
// the address failed) it is a plain text field.
export function WfsLayerPicker({
	id,
	layers,
	value,
	onChange,
}: {
	id: string
	layers: WfsLayerOption[]
	value: string
	onChange: (name: string) => void
}) {
	const { t } = useTranslation()
	const prefix = 'workspace.layersPanel.importWizard.source'
	const [filter, setFilter] = useState('')

	if (layers.length === 0) {
		return (
			<FormField id={id} label={t(`${prefix}.layerLabel`)}>
				<Input id={id} value={value} onChange={(event) => onChange(event.target.value)} />
			</FormField>
		)
	}

	const needle = filter.trim().toLowerCase()
	const shown = layers.filter(
		(layer) =>
			needle === '' ||
			layer.name.toLowerCase().includes(needle) ||
			layer.title.toLowerCase().includes(needle),
	)

	return (
		<FormField id={id} label={t(`${prefix}.layerLabel`)}>
			<Input
				id={id}
				value={filter}
				placeholder={t(`${prefix}.layerFilter`, { count: layers.length })}
				onChange={(event) => setFilter(event.target.value)}
			/>
			<div className="max-h-44 overflow-y-auto rounded-lg border">
				{shown.length === 0 && (
					<p className="px-2.5 py-2 text-sm text-muted-foreground">{t(`${prefix}.layerNone`)}</p>
				)}
				{shown.map((layer) => (
					<button
						key={layer.name}
						type="button"
						aria-pressed={layer.name === value}
						onClick={() => onChange(layer.name)}
						className={cn(
							'flex w-full flex-col items-start px-2.5 py-1.5 text-left hover:bg-accent/60',
							layer.name === value && 'bg-accent',
						)}
					>
						<span className="text-sm">{layer.title}</span>
						{layer.title !== layer.name && (
							<span className="text-xs text-muted-foreground">{layer.name}</span>
						)}
					</button>
				))}
			</div>
		</FormField>
	)
}
