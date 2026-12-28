import { Plus, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import type { AttributeRow } from '@/lib/layer-tree/feature-draft'
import { LAYER_PALETTE } from '@/lib/layer-tree/palette'
import { cn } from '@/lib/utils'

// Maquette 3 — « Attributs » of an Objet: free key/value pairs (the ones an
// import brought show up here too). A row is sent when the user leaves it.
interface AttributesEditorProps {
	rows: AttributeRow[]
	readOnly: boolean
	onChange: (rows: AttributeRow[]) => void
	onCommit: (rows: AttributeRow[]) => void
}

export function AttributesEditor({ rows, readOnly, onChange, onCommit }: AttributesEditorProps) {
	const { t } = useTranslation()

	function edit(rowId: string, patch: Partial<Pick<AttributeRow, 'key' | 'value'>>) {
		onChange(rows.map((row) => (row.rowId === rowId ? { ...row, ...patch } : row)))
	}

	function remove(rowId: string) {
		const next = rows.filter((row) => row.rowId !== rowId)
		onChange(next)
		onCommit(next)
	}

	return (
		<div className="flex flex-col gap-1.5">
			<Label>{t('workspace.layerFeature.attributes')}</Label>
			{rows.length === 0 && readOnly && (
				<p className="text-xs text-muted-foreground">{t('workspace.layerFeature.noAttributes')}</p>
			)}
			<ul className="flex flex-col gap-1">
				{rows.map((row) => (
					<li key={row.rowId} className="flex items-center gap-1.5">
						<Input
							aria-label={t('workspace.layerFeature.attributeKey')}
							value={row.key}
							readOnly={readOnly}
							maxLength={100}
							className="h-8 w-2/5 font-mono text-xs"
							onChange={(event) => edit(row.rowId, { key: event.target.value })}
							onBlur={() => onCommit(rows)}
						/>
						<Input
							aria-label={t('workspace.layerFeature.attributeValue')}
							value={row.value}
							readOnly={readOnly}
							maxLength={1000}
							className="h-8 flex-1 text-xs"
							onChange={(event) => edit(row.rowId, { value: event.target.value })}
							onBlur={() => onCommit(rows)}
						/>
						{!readOnly && (
							<button
								type="button"
								aria-label={t('workspace.layerFeature.removeAttribute', { key: row.key })}
								className="rounded p-1 text-muted-foreground hover:bg-accent"
								onClick={() => remove(row.rowId)}
							>
								<X className="size-4" />
							</button>
						)}
					</li>
				))}
			</ul>
			{!readOnly && (
				<button
					type="button"
					className="flex w-fit items-center gap-1 text-sm text-primary hover:underline"
					onClick={() =>
						onChange([...rows, { rowId: `attr-new-${crypto.randomUUID()}`, key: '', value: '' }])
					}
				>
					<Plus className="size-4" />
					{t('workspace.layerFeature.addAttribute')}
				</button>
			)}
		</div>
	)
}

export interface FeatureStyleValues {
	color: string | null
	strokeWidth: number | null
	fillOpacity: number | null
}

interface StyleEditorProps {
	layerName: string
	// What the Objet shows: its own override, else what it inherits.
	shown: { color: string; strokeWidth: number; fillOpacity: number }
	custom: FeatureStyleValues
	geometryType: 'Point' | 'LineString' | 'Polygon'
	readOnly: boolean
	onChange: (values: Partial<FeatureStyleValues>) => void
}

// « Hérité de X · Personnaliser », and once personalised « Revenir au style du
// calque ». A field left at null keeps following the Calque.
export function StyleEditor({
	layerName,
	shown,
	custom,
	geometryType,
	readOnly,
	onChange,
}: StyleEditorProps) {
	const { t } = useTranslation()
	// The sliders follow the finger; the value is sent when it is released.
	const [stroke, setStroke] = useState(shown.strokeWidth)
	const [fill, setFill] = useState(shown.fillOpacity)
	useEffect(() => setStroke(shown.strokeWidth), [shown.strokeWidth])
	useEffect(() => setFill(shown.fillOpacity), [shown.fillOpacity])
	const isCustom =
		custom.color !== null || custom.strokeWidth !== null || custom.fillOpacity !== null
	return (
		<div className="flex flex-col gap-2">
			<Label>{t('workspace.layerFeature.style')}</Label>
			<div className="flex items-center gap-2 text-sm">
				<span
					aria-hidden="true"
					className="size-5 shrink-0 rounded-md"
					style={{ backgroundColor: shown.color }}
				/>
				<span className="flex-1">
					{isCustom
						? t('workspace.layerFeature.styleCustom')
						: t('workspace.layerFeature.styleInherited', { name: layerName })}
				</span>
				{!readOnly && !isCustom && (
					<button
						type="button"
						className="text-primary hover:underline"
						onClick={() => onChange({ color: shown.color })}
					>
						{t('workspace.layerFeature.customize')}
					</button>
				)}
				{!readOnly && isCustom && (
					<button
						type="button"
						className="text-primary hover:underline"
						onClick={() => onChange({ color: null, strokeWidth: null, fillOpacity: null })}
					>
						{t('workspace.layerFeature.resetStyle')}
					</button>
				)}
			</div>
			{!readOnly && isCustom && (
				<div className="flex flex-col gap-3 rounded-md border p-3">
					<div className="flex flex-wrap gap-2">
						{LAYER_PALETTE.map((swatch) => {
							const label = t(`workspace.layersPanel.colors.${swatch.labelKey}`)
							return (
								<button
									key={swatch.value}
									type="button"
									aria-label={t('workspace.layersPanel.settings.colorOption', { name: label })}
									aria-pressed={shown.color === swatch.value}
									onClick={() => onChange({ color: swatch.value })}
									className={cn(
										'size-6 rounded-md ring-offset-2',
										shown.color === swatch.value && 'ring-2 ring-foreground',
									)}
									style={{ backgroundColor: swatch.value }}
								/>
							)
						})}
					</div>
					{geometryType !== 'Point' && (
						<div className="flex flex-col gap-1.5">
							<Label className="text-xs">
								{t('workspace.layersPanel.settings.stroke', { value: stroke })}
							</Label>
							<Slider
								min={1}
								max={20}
								step={1}
								value={[stroke]}
								onValueChange={([value]) => setStroke(value ?? stroke)}
								onValueCommit={([value]) => onChange({ strokeWidth: value ?? null })}
							/>
						</div>
					)}
					{geometryType === 'Polygon' && (
						<div className="flex flex-col gap-1.5">
							<Label className="text-xs">
								{t('workspace.layersPanel.settings.fillOpacity', { value: fill })}
							</Label>
							<Slider
								min={0}
								max={100}
								step={1}
								value={[fill]}
								onValueChange={([value]) => setFill(value ?? fill)}
								onValueCommit={([value]) => onChange({ fillOpacity: value ?? null })}
							/>
						</div>
					)}
				</div>
			)}
		</div>
	)
}
