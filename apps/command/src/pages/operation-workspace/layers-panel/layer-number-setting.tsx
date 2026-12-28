import {
	COLOR_RAMPS,
	type ColorRamp,
	type ColorRule,
	type LayerAttribute,
	MAX_STEP_COUNT,
	MIN_STEP_COUNT,
	type OpacityRule,
	numberOutput,
	rampColor,
	stepShare,
	withBreak,
} from '@faufil/domain'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import type { NumberMode, NumberRule, NumberSource } from '@/lib/layer-tree/number-rules'
import { cn } from '@/lib/utils'

type Output = string | number
type ClassRule = ColorRule | OpacityRule
const STEP_COUNTS = Array.from(
	{ length: MAX_STEP_COUNT - MIN_STEP_COUNT + 1 },
	(_, i) => MIN_STEP_COUNT + i,
)

// The attribute a Calque is styled by, text or number alike.
export function AttributeSelect(props: {
	headingId: string
	value: string
	attributes: LayerAttribute[]
	onChange: (attribute: string) => void
}) {
	const { headingId, value, attributes, onChange } = props
	return (
		<Select
			aria-labelledby={headingId}
			value={value}
			onChange={(event) => onChange(event.target.value)}
		>
			{!attributes.some((entry) => entry.key === value) && <option value={value}>{value}</option>}
			{attributes.map((entry) => (
				<option key={entry.key} value={entry.key}>
					{entry.key}
				</option>
			))}
		</Select>
	)
}

interface NumberRuleListProps {
	property: 'color' | 'opacity'
	rule: NumberRule
	headingId: string
	attributes: LayerAttribute[]
	numbers: NumberSource
	// The fixed value, which « Sans valeur » takes.
	fixed: Output
	onChange: (rule: NumberRule | ClassRule) => void
	// The rule for another attribute: classes for a text one, steps for a number one.
	build: (attribute: string, previous: NumberRule) => ClassRule | null
	// A new rule for `attribute`, keeping the ramp or percentages of `previous`.
	rebuild: (
		attribute: string,
		previous: NumberRule,
		options?: { mode?: NumberMode; count?: number },
	) => NumberRule | null
}

function outputAt(rule: NumberRule, share: number): Output {
	const output = numberOutput(rule, share)
	return typeof output === 'number' ? Math.round(output) : output
}

function useFormat() {
	const { i18n } = useTranslation()
	const format = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 })
	return (value: number) => format.format(value)
}

// Planche v3-paliers — a number attribute: equal-count steps
// (bounds editable, count per step) or a continuous gradient between two bounds.
export function NumberRuleList(props: NumberRuleListProps) {
	const { rule, headingId, attributes, numbers, onChange, build, rebuild } = props
	const { t } = useTranslation()
	const canStep = numbers.steps(rule.attribute, MIN_STEP_COUNT) !== null
	const recompute = (options: { mode?: NumberMode; count?: number } = {}) => {
		const next = rebuild(rule.attribute, rule, options)
		if (next) onChange(next)
	}
	const modes: { key: NumberMode; label: string; disabled: boolean }[] = [
		{ key: 'steps', label: t('workspace.layersPanel.settings.steps.steps'), disabled: !canStep },
		{ key: 'gradient', label: t('workspace.layersPanel.settings.steps.gradient'), disabled: false },
	]

	return (
		<div className="flex flex-col gap-2">
			<AttributeSelect
				headingId={headingId}
				value={rule.attribute}
				attributes={attributes}
				onChange={(attribute) => {
					const next = build(attribute, rule)
					if (next) onChange(next)
				}}
			/>
			{'ramp' in rule ? (
				<RampPicker
					value={rule.ramp}
					onChange={(ramp) => onChange({ ...rule, ramp } as NumberRule)}
				/>
			) : (
				<OpacityRange rule={rule} onChange={onChange} />
			)}
			<div className="flex items-center justify-between gap-2">
				<div className="flex rounded-md border p-0.5 text-xs">
					{modes.map((mode) => (
						<button
							key={mode.key}
							type="button"
							aria-pressed={rule.mode === mode.key}
							disabled={mode.disabled}
							onClick={() => rule.mode !== mode.key && recompute({ mode: mode.key })}
							className={cn(
								'rounded px-2 py-0.5 disabled:opacity-50',
								rule.mode === mode.key
									? 'bg-background font-medium shadow-sm'
									: 'text-muted-foreground',
							)}
						>
							{mode.label}
						</button>
					))}
				</div>
				{rule.mode === 'steps' && (
					<div className="flex items-center gap-1.5 text-xs text-muted-foreground">
						<Select
							aria-label={t('workspace.layersPanel.settings.steps.countLabel')}
							className="h-7 w-16 text-xs"
							value={String(rule.count)}
							onChange={(event) => recompute({ count: Number(event.target.value) })}
						>
							{STEP_COUNTS.map((count) => (
								<option key={count} value={String(count)}>
									{count}
								</option>
							))}
						</Select>
						{t('workspace.layersPanel.settings.steps.count')}
					</div>
				)}
			</div>
			{rule.mode === 'steps' ? (
				<StepRows {...props} rule={rule} />
			) : (
				<GradientBounds rule={rule} onChange={onChange} />
			)}
			<Button
				type="button"
				variant="outline"
				size="sm"
				className="self-end"
				onClick={() => recompute()}
			>
				{t('workspace.layersPanel.settings.classes.recompute')}
			</Button>
		</div>
	)
}

// Five hard-edged segments, light to dark, as the steps will look.
function rampSegments(ramp: ColorRamp): string {
	const stops = [0, 1, 2, 3, 4].map((i) => {
		const color = rampColor(ramp, stepShare(i, 5))
		return `${color} ${i * 20}% ${(i + 1) * 20}%`
	})
	return `linear-gradient(to right, ${stops.join(', ')})`
}

function RampPicker(props: { value: ColorRamp; onChange: (ramp: ColorRamp) => void }) {
	const { t } = useTranslation()
	return (
		<div className="flex gap-2">
			{COLOR_RAMPS.map((ramp) => (
				<button
					key={ramp.key}
					type="button"
					aria-pressed={props.value === ramp.key}
					aria-label={t('workspace.layersPanel.settings.steps.ramp', {
						name: t(`workspace.layersPanel.colors.${ramp.key}`),
					})}
					onClick={() => props.onChange(ramp.key)}
					className={cn(
						'h-6 flex-1 rounded-md ring-offset-2',
						props.value === ramp.key && 'ring-2 ring-foreground',
					)}
					style={{ background: rampSegments(ramp.key) }}
				/>
			))}
		</div>
	)
}

function percentInput(value: number, label: string, onChange: (value: number) => void) {
	return (
		<Input
			type="number"
			min={0}
			max={100}
			aria-label={label}
			className="h-7 w-16 px-2 text-right tabular-nums"
			value={value}
			onChange={(event) => {
				const next = Math.round(Number(event.target.value))
				if (Number.isFinite(next)) onChange(Math.min(100, Math.max(0, next)))
			}}
		/>
	)
}

function OpacityRange(props: {
	rule: Extract<NumberRule, { from: number }>
	onChange: (rule: NumberRule) => void
}) {
	const { rule, onChange } = props
	const { t } = useTranslation()
	return (
		<div className="flex items-center gap-2 text-xs">
			{percentInput(rule.from, t('workspace.layersPanel.settings.steps.opacityFrom'), (from) =>
				onChange({ ...rule, from }),
			)}
			% →
			{percentInput(rule.to, t('workspace.layersPanel.settings.steps.opacityTo'), (to) =>
				onChange({ ...rule, to }),
			)}
			%
		</div>
	)
}

// A bound typed by hand applies when the field is left, kept between its
// neighbours (withBreak).
function BoundInput(props: { value: number; label: string; onCommit: (value: number) => void }) {
	const [text, setText] = useState<string | null>(null)
	const commit = () => {
		const value = Number((text ?? '').replace(',', '.'))
		if (text !== null && text.trim() !== '' && Number.isFinite(value)) props.onCommit(value)
		setText(null)
	}
	return (
		<Input
			inputMode="decimal"
			aria-label={props.label}
			className="h-7 w-20 px-2 text-right tabular-nums"
			value={text ?? String(props.value)}
			onChange={(event) => setText(event.target.value)}
			onBlur={commit}
			onKeyDown={(event) => event.key === 'Enter' && commit()}
		/>
	)
}

function Swatch({ output }: { output: Output }) {
	if (typeof output === 'number') {
		return <span className="w-10 shrink-0 text-xs tabular-nums">{output} %</span>
	}
	return <span className="size-6 shrink-0 rounded-md" style={{ backgroundColor: output }} />
}

function StepRows(props: NumberRuleListProps & { rule: Extract<NumberRule, { mode: 'steps' }> }) {
	const { rule, numbers, fixed, onChange } = props
	const { t } = useTranslation()
	const format = useFormat()
	const steps = rule.breaks.length - 1
	const counts = numbers.counts(rule.attribute, rule.breaks)
	const none = numbers.none(rule.attribute)
	return (
		<ul className="flex flex-col gap-1" data-testid={`layer-${props.property}-steps`}>
			{rule.breaks.slice(0, -1).map((low, index) => {
				const high = rule.breaks[index + 1] as number
				const last = index === steps - 1
				const label = t('workspace.layersPanel.settings.steps.range', {
					from: format(low),
					to: format(high),
				})
				return (
					<li key={`${index}-${low}`} className="flex items-center gap-2 text-sm">
						<Swatch output={outputAt(rule, stepShare(index, steps))} />
						<span className="flex min-w-0 flex-1 items-center gap-1.5">
							<span className="w-10 shrink-0 text-right tabular-nums">{format(low)}</span>{' '}
							{t('workspace.layersPanel.settings.steps.to')}
							{last ? (
								` ${format(high)}`
							) : (
								<BoundInput
									value={high}
									label={t('workspace.layersPanel.settings.steps.upperOf', { value: label })}
									onCommit={(value) =>
										onChange({ ...rule, breaks: withBreak(rule.breaks, index + 1, value) })
									}
								/>
							)}
						</span>
						{counts && (
							<span className="text-xs text-muted-foreground tabular-nums">{counts[index]}</span>
						)}
					</li>
				)
			})}
			{none !== null && none > 0 && (
				<li className="flex items-center gap-2 text-sm text-muted-foreground">
					<Swatch output={fixed} />
					<span className="flex-1">{t('workspace.layersPanel.settings.classes.none')}</span>
					<span className="text-xs tabular-nums">{none}</span>
				</li>
			)}
		</ul>
	)
}

function GradientBounds(props: {
	rule: Extract<NumberRule, { mode: 'gradient' }>
	onChange: (rule: NumberRule) => void
}) {
	const { rule, onChange } = props
	const { t } = useTranslation()
	return (
		<div className="flex items-center gap-2 text-xs">
			<Swatch output={outputAt(rule, 0)} />
			<BoundInput
				value={rule.min}
				label={t('workspace.layersPanel.settings.steps.min')}
				onCommit={(min) => onChange({ ...rule, min: Math.min(min, rule.max) })}
			/>
			→
			<BoundInput
				value={rule.max}
				label={t('workspace.layersPanel.settings.steps.max')}
				onCommit={(max) => onChange({ ...rule, max: Math.max(max, rule.min) })}
			/>
			<Swatch output={outputAt(rule, 1)} />
		</div>
	)
}
