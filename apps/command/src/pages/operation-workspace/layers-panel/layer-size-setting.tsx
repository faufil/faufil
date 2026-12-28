import {
	type AttributeSizeRule,
	type LayerAttribute,
	type LayerStyleRules,
	MAX_POINT_RADIUS,
	type SizeRule,
	attributeSizeRule,
	hasPointGeometry,
	resolveStyleRule,
} from '@faufil/domain'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { featuresUnder } from '@/lib/layer-tree/map-objects'
import type { WireLayer, WireLayerTree } from '@/lib/layer-tree/types'
import { cn } from '@/lib/utils'

import type { WireLayerLink } from './linked/use-layer-links'
import { useLinkedMetadata } from './use-layer-attributes'

const HEADING_ID = 'layer-size-heading'

interface LayerSizeSettingProps {
	// The rule the Calque follows now, its own or inherited.
	rule: SizeRule
	// The Calque sets the size itself (else it follows its parent).
	explicit: boolean
	canInherit: boolean
	// Only number attributes size a point.
	attributes: LayerAttribute[]
	onChange: (rule: SizeRule | undefined) => void
}

// Planche v3-classes-taille — « Taille des points » : Fixe
// (the square), or a disc whose area follows a number attribute, between two
// radii. Shown only when the Calque or its sub-Calques have points.
export function LayerSizeSetting(props: LayerSizeSettingProps) {
	const { rule, explicit, canInherit, attributes, onChange } = props
	const { t } = useTranslation()
	const first = attributes[0]
	const build = (key: string, previous: SizeRule) =>
		attributeSizeRule(key, attributes.find((entry) => entry.key === key)?.max ?? null, previous)
	const modes = [
		{ key: 'fixed', active: rule.mode === 'fixed', next: (): SizeRule => ({ mode: 'fixed' }) },
		{
			key: 'byAttribute',
			active: rule.mode !== 'fixed',
			next: () => first && build(first.key, rule),
		},
	] as const

	return (
		<div className="flex flex-col gap-1.5" data-testid="layer-size-setting">
			<div className="flex items-center justify-between gap-2">
				<Label id={HEADING_ID}>{t('workspace.layersPanel.settings.size.title')}</Label>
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
			{rule.mode === 'attribute' && (
				<SizeByAttribute rule={rule} attributes={attributes} build={build} onChange={onChange} />
			)}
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

function SizeByAttribute(props: {
	rule: AttributeSizeRule
	attributes: LayerAttribute[]
	build: (key: string, previous: SizeRule) => AttributeSizeRule
	onChange: (rule: SizeRule) => void
}) {
	const { rule, attributes, build, onChange } = props
	const { t } = useTranslation()
	const known = attributes.some((entry) => entry.key === rule.attribute)
	const setRadius = (key: 'minRadius' | 'maxRadius', radius: number) => {
		const next = { ...rule, [key]: radius }
		// The two radii never cross: the other one follows.
		if (key === 'minRadius') next.maxRadius = Math.max(next.maxRadius, radius)
		else next.minRadius = Math.min(next.minRadius, radius)
		onChange(next)
	}
	const radiusInput = (key: 'minRadius' | 'maxRadius', label: string) => (
		<RadiusInput label={label} value={rule[key]} onCommit={(radius) => setRadius(key, radius)} />
	)

	return (
		<div className="flex flex-col gap-1.5">
			<Select
				aria-labelledby={HEADING_ID}
				value={rule.attribute}
				onChange={(event) => onChange(build(event.target.value, rule))}
			>
				{!known && <option value={rule.attribute}>{rule.attribute}</option>}
				{attributes.map((entry) => (
					<option key={entry.key} value={entry.key}>
						{entry.min !== null && entry.max !== null
							? t('workspace.layersPanel.settings.size.option', {
									key: entry.key,
									min: entry.min,
									max: entry.max,
								})
							: entry.key}
					</option>
				))}
			</Select>
			<div className="flex items-center gap-2 text-xs whitespace-nowrap">
				{t('workspace.layersPanel.settings.size.from')}
				{radiusInput('minRadius', t('workspace.layersPanel.settings.size.minRadius'))}
				{t('workspace.layersPanel.settings.size.to')}
				{radiusInput('maxRadius', t('workspace.layersPanel.settings.size.maxRadius'))}
			</div>
			<Button
				type="button"
				variant="outline"
				size="sm"
				className="self-end"
				title={t('workspace.layersPanel.settings.size.recomputeHelp')}
				onClick={() => onChange(build(rule.attribute, rule))}
			>
				{t('workspace.layersPanel.settings.classes.recompute')}
			</Button>
		</div>
	)
}

// A radius typed freely, applied on Enter or when leaving the field: applying
// each keystroke would turn the « 3 » of « 30 » into a radius and drag the
// other one down with it.
function RadiusInput(props: { label: string; value: number; onCommit: (radius: number) => void }) {
	const { label, value, onCommit } = props
	const [draft, setDraft] = useState<string | null>(null)
	const commit = () => {
		const typed = Math.round(Number(draft))
		setDraft(null)
		if (draft === null || draft.trim() === '' || !Number.isFinite(typed)) return
		onCommit(Math.min(MAX_POINT_RADIUS, Math.max(1, typed)))
	}
	return (
		<span className="flex items-center gap-1">
			<Input
				type="number"
				min={1}
				max={MAX_POINT_RADIUS}
				step={1}
				className="h-7 w-16 px-2 text-right tabular-nums"
				aria-label={label}
				value={draft ?? value}
				onChange={(event) => setDraft(event.target.value)}
				onBlur={commit}
				onKeyDown={(event) => event.key === 'Enter' && commit()}
			/>
			px
		</span>
	)
}

// The Calque's rules with the size replaced (undefined = back to inherited).
export function withSizeRule(
	current: LayerStyleRules | null,
	size: SizeRule | undefined,
): LayerStyleRules | null {
	const { size: _previous, ...others } = current ?? {}
	const rules = size === undefined ? others : { ...others, size }
	return Object.keys(rules).length > 0 ? rules : null
}

// Whether the Calque or its sub-Calques have points: an Objet ponctuel, or for
// a Calque lié a point layer in its PMTiles.
export function useHasPoints(layer: WireLayer, tree: WireLayerTree, link?: WireLayerLink): boolean {
	const metadata = useLinkedMetadata(link)
	if (link) return metadata !== undefined && hasPointGeometry(metadata)
	return featuresUnder(tree, { kind: 'layer', id: layer.id }).some(
		(feature) => feature.geometry.type === 'Point',
	)
}

// « Taille des points » being edited in a Calque's settings; `props` is null
// when the Calque has no point to size.
export function useSizeDraft(args: {
	layer: WireLayer
	tree: WireLayerTree
	link?: WireLayerLink
	attributes: LayerAttribute[]
}) {
	const { layer, tree, link, attributes } = args
	const [value, setValue] = useState(layer.styleRules?.size)
	const hasPoints = useHasPoints(layer, tree, link)
	const parentId = layer.parentLayerId
	const inherited: SizeRule = parentId
		? resolveStyleRule(tree.layers, parentId, 'size')
		: { mode: 'fixed' }
	const props: LayerSizeSettingProps = {
		rule: value ?? inherited,
		explicit: value !== undefined,
		canInherit: !!parentId,
		attributes: attributes.filter((entry) => entry.kind === 'number'),
		// « Fixe » at the root is the same as nothing set.
		onChange: (rule) => setValue(rule?.mode === 'fixed' && !parentId ? undefined : rule),
	}
	return {
		props: hasPoints ? props : null,
		apply: (current: LayerStyleRules | null) => withSizeRule(current, value),
	}
}
