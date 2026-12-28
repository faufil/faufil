import type { ColorRule, LayerAttribute, OpacityRule } from '@faufil/domain'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { ClassCounts } from '@/lib/layer-tree/class-counts'
import type { NumberSource } from '@/lib/layer-tree/number-rules'
import { CLASS_COLOR_CHOICES } from '@/lib/layer-tree/palette'
import { cn } from '@/lib/utils'

import { AttributeSelect, NumberRuleList } from './layer-number-setting'

type ClassRule = ColorRule | OpacityRule
type Classed = Extract<ClassRule, { mode: 'classes' }>
type Output = string | number
type Slot = number | 'other' | 'none'

function outputs(rule: Classed): Output[] {
	return rule.classes.map((entry) => ('color' in entry ? entry.color : entry.opacity))
}

function withOutput(rule: Classed, slot: number | 'other', output: Output): Classed {
	if (slot === 'other') return { ...rule, other: output } as Classed
	const classes = rule.classes.map((entry, index) => {
		if (index !== slot) return entry
		return 'color' in entry ? { ...entry, color: output } : { ...entry, opacity: output }
	})
	return { ...rule, classes } as Classed
}

interface LayerClassSettingProps {
	property: 'color' | 'opacity'
	// The rule the Calque follows now, its own or inherited.
	rule: ClassRule
	// The Calque sets the property itself (else it follows its parent).
	explicit: boolean
	canInherit: boolean
	// A class per value of a text attribute, steps or a gradient for a number one.
	attributes: LayerAttribute[]
	numbers: NumberSource
	// Objets per class; null for a Calque lié (the PMTiles lists no count).
	counts: (rule: Classed) => ClassCounts | null
	// The fixed value, which « Sans valeur » takes.
	fixed: Output
	onChange: (rule: ClassRule | undefined) => void
	onFixedChange: (value: Output) => void
	// The rule for `attribute`, keeping what `previous` already set for it.
	build: (attribute: string, previous: ClassRule) => ClassRule | null
	rebuild: Parameters<typeof NumberRuleList>[0]['rebuild']
	// The « Fixe » control (palette or slider).
	children: ReactNode
}

// Planche v3-classes-taille — « Couleur » or « Opacité »:
// Fixe, or one value per class of a text attribute, eight at most plus
// « Autres ». A click on a class's color or percentage changes it.
export function LayerClassSetting(props: LayerClassSettingProps) {
	const { property, rule, explicit, canInherit, attributes, onChange, build, children } = props
	const { t } = useTranslation()
	const headingId = `layer-${property}-heading`
	const first = attributes[0]
	const modes = [
		{ key: 'fixed', active: rule.mode === 'fixed', next: (): ClassRule => ({ mode: 'fixed' }) },
		{
			key: 'byAttribute',
			active: rule.mode !== 'fixed',
			next: (): ClassRule | null => (first ? build(first.key, rule) : null),
		},
	] as const
	const title =
		property === 'color'
			? t('workspace.layersPanel.settings.color')
			: t('workspace.layersPanel.settings.classes.opacity')

	return (
		<div className="flex flex-col gap-1.5" data-testid={`layer-${property}-setting`}>
			<div className="flex items-center justify-between gap-2">
				<Label id={headingId}>{title}</Label>
				<div className="flex rounded-md border p-0.5 text-xs">
					{modes.map((mode) => (
						<button
							key={mode.key}
							type="button"
							aria-pressed={mode.active}
							disabled={!mode.active && mode.key === 'byAttribute' && !first}
							onClick={() => {
								const next = mode.next()
								if (!mode.active && next) onChange(next)
							}}
							className={cn(
								'rounded px-2 py-0.5 disabled:opacity-50',
								mode.active ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground',
							)}
						>
							{t(`workspace.layersPanel.settings.classes.${mode.key}`)}
						</button>
					))}
				</div>
			</div>
			{rule.mode === 'classes' && <ClassList {...props} rule={rule} headingId={headingId} />}
			{(rule.mode === 'steps' || rule.mode === 'gradient') && (
				<NumberRuleList {...props} rule={rule} headingId={headingId} />
			)}
			{rule.mode === 'fixed' && children}
			{explicit && canInherit && (
				<button
					type="button"
					className="w-fit text-xs text-primary hover:underline"
					onClick={() => onChange(undefined)}
				>
					{t('workspace.layersPanel.settings.classes.inherit')}
				</button>
			)}
		</div>
	)
}

interface Row {
	slot: Slot
	label: string
	count: number | null
	output: Output
}

// The classes, then « Autres » (left out when no Objet falls in it), then
// « Sans valeur » when some Objets have none; counts unknown for a Calque lié.
function classRows(
	rule: Classed,
	known: ClassCounts | null,
	fixed: Output,
	t: ReturnType<typeof useTranslation>['t'],
): Row[] {
	const values = outputs(rule)
	const rows: Row[] = (rule.classes as { value: string }[]).map((entry, index) => ({
		slot: index,
		label: entry.value,
		count: known?.perClass[index] ?? null,
		output: values[index] as Output,
	}))
	if (!known) {
		const label = t('workspace.layersPanel.settings.classes.otherUnknown')
		return [...rows, { slot: 'other', label, count: null, output: rule.other }]
	}
	if (known.otherObjects > 0) {
		const label = t('workspace.layersPanel.settings.classes.other', { count: known.otherValues })
		rows.push({ slot: 'other', label, count: known.otherObjects, output: rule.other })
	}
	if (known.none > 0) {
		const label = t('workspace.layersPanel.settings.classes.none')
		rows.push({ slot: 'none', label, count: known.none, output: fixed })
	}
	return rows
}

function ClassList(props: LayerClassSettingProps & { rule: Classed; headingId: string }) {
	const { property, rule, attributes, counts, fixed, onChange, onFixedChange, build, headingId } =
		props
	const { t } = useTranslation()
	const attribute = attributes.find((entry) => entry.key === rule.attribute)
	const pick = (key: string) => {
		const next = build(key, rule)
		if (next) onChange(next)
	}
	const rows = classRows(rule, counts(rule), fixed, t)
	const setOutput = (slot: Slot, output: Output) =>
		slot === 'none' ? onFixedChange(output) : onChange(withOutput(rule, slot, output))

	return (
		<div className="flex flex-col gap-1.5">
			<AttributeSelect
				headingId={headingId}
				value={rule.attribute}
				attributes={attributes}
				onChange={pick}
			/>
			<ul className="flex flex-col gap-1" data-testid={`layer-${property}-classes`}>
				{rows.map((row) => (
					<li key={String(row.slot)} className="flex items-center gap-2 text-sm">
						<OutputEditor
							property={property}
							label={row.label}
							output={row.output}
							onChange={(output) => setOutput(row.slot, output)}
						/>
						<span className="min-w-0 flex-1 truncate">{row.label}</span>
						{row.count !== null && (
							<span className="text-xs text-muted-foreground tabular-nums">{row.count}</span>
						)}
					</li>
				))}
			</ul>
			<div className="flex items-center justify-between gap-2">
				{attribute?.truncated ? (
					<span className="text-xs text-muted-foreground">
						{t('workspace.layersPanel.settings.classes.tooMany')}
					</span>
				) : (
					<span />
				)}
				<Button type="button" variant="outline" size="sm" onClick={() => pick(rule.attribute)}>
					{t('workspace.layersPanel.settings.classes.recompute')}
				</Button>
			</div>
		</div>
	)
}

function OutputEditor({
	property,
	label,
	output,
	onChange,
}: {
	property: 'color' | 'opacity'
	label: string
	output: Output
	onChange: (output: Output) => void
}) {
	const { t } = useTranslation()
	if (property === 'opacity') {
		return (
			<span className="flex items-center gap-1 text-xs">
				<Input
					type="number"
					min={0}
					max={100}
					step={1}
					className="h-7 w-16 px-2 text-right tabular-nums"
					aria-label={t('workspace.layersPanel.settings.classes.opacityOf', { value: label })}
					value={output}
					onChange={(event) => {
						const value = Math.round(Number(event.target.value))
						if (Number.isFinite(value)) onChange(Math.min(100, Math.max(0, value)))
					}}
				/>
				%
			</span>
		)
	}
	return <ColorPicker label={label} color={String(output)} onChange={onChange} />
}

function ColorPicker(props: { label: string; color: string; onChange: (color: string) => void }) {
	const { label, color: output, onChange } = props
	const { t } = useTranslation()
	const [open, setOpen] = useState(false)
	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger
				aria-label={t('workspace.layersPanel.settings.classes.colorOf', { value: label })}
				className="size-6 shrink-0 rounded-md ring-offset-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
				style={{ backgroundColor: String(output) }}
			/>
			<PopoverContent align="start" className="w-auto p-2">
				<div className="grid grid-cols-5 gap-2">
					{CLASS_COLOR_CHOICES.map((swatch) => (
						<button
							key={swatch.value}
							type="button"
							aria-label={t('workspace.layersPanel.settings.colorOption', {
								name: t(`workspace.layersPanel.colors.${swatch.labelKey}`),
							})}
							aria-pressed={output === swatch.value}
							onClick={() => {
								onChange(swatch.value)
								setOpen(false)
							}}
							className={cn(
								'size-7 rounded-md ring-offset-2',
								output === swatch.value && 'ring-2 ring-foreground',
							)}
							style={{ backgroundColor: swatch.value }}
						/>
					))}
				</div>
			</PopoverContent>
		</Popover>
	)
}
