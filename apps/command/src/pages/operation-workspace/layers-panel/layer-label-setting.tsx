import {
	type LabelRule,
	type LayerAttribute,
	type LayerStyleRules,
	resolveStyleRule,
} from '@faufil/domain'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import type { WireLayer, WireLayerTree } from '@/lib/layer-tree/types'
import { cn } from '@/lib/utils'

import type { WireLayerLink } from './linked/use-layer-links'
import { useLayerAttributes } from './use-layer-attributes'

const NAME_VALUE = 'name:'
const ATTRIBUTE_PREFIX = 'attr:'

function optionValue(rule: LabelRule): string {
	if (rule.mode === 'name') return NAME_VALUE
	return rule.mode === 'attribute' ? `${ATTRIBUTE_PREFIX}${rule.attribute}` : ''
}

function ruleFromValue(value: string): LabelRule {
	if (value.startsWith(ATTRIBUTE_PREFIX)) {
		return { mode: 'attribute', attribute: value.slice(ATTRIBUTE_PREFIX.length) }
	}
	return value === NAME_VALUE ? { mode: 'name' } : { mode: 'none' }
}

interface LayerLabelSettingProps {
	layer: WireLayer
	tree: WireLayerTree
	attributes: LayerAttribute[]
	// A Calque lié has no Objet name, only its attributes.
	linked: boolean
	// undefined = inherited from the parent Calque.
	value: LabelRule | undefined
	onChange: (value: LabelRule | undefined) => void
}

// Maquette v3 — « Étiquette » : Aucune, or one attribute,
// the Objet's name first. Left untouched it follows the parent Calque.
export function LayerLabelSetting(props: LayerLabelSettingProps) {
	const { layer, tree, attributes, linked, value, onChange } = props
	const { t } = useTranslation()
	const inherited = layer.parentLayerId
		? resolveStyleRule(tree.layers, layer.parentLayerId, 'label')
		: ({ mode: 'none' } as const)
	const shown = value ?? inherited
	const firstChoice: LabelRule = linked
		? attributes[0]
			? { mode: 'attribute', attribute: attributes[0].key }
			: { mode: 'none' }
		: { mode: 'name' }
	const modes = [
		{ key: 'none', active: shown.mode === 'none', rule: { mode: 'none' } as LabelRule },
		{ key: 'byAttribute', active: shown.mode !== 'none', rule: firstChoice },
	]

	return (
		<div className="flex flex-col gap-1.5" data-testid="layer-label-setting">
			<div className="flex items-center justify-between gap-2">
				<Label id="layer-label-heading">{t('workspace.layersPanel.settings.label.title')}</Label>
				<div className="flex rounded-md border p-0.5 text-xs">
					{modes.map((mode) => (
						<button
							key={mode.key}
							type="button"
							aria-pressed={mode.active}
							onClick={() => !mode.active && onChange(mode.rule)}
							className={cn(
								'rounded px-2 py-0.5',
								mode.active ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground',
							)}
						>
							{t(`workspace.layersPanel.settings.label.${mode.key}`)}
						</button>
					))}
				</div>
			</div>
			{shown.mode !== 'none' && (
				<Select
					aria-labelledby="layer-label-heading"
					value={optionValue(shown)}
					onChange={(event) => onChange(ruleFromValue(event.target.value))}
				>
					{!linked && (
						<option value={NAME_VALUE}>{t('workspace.layersPanel.settings.label.name')}</option>
					)}
					{shown.mode === 'attribute' && !attributes.some((a) => a.key === shown.attribute) && (
						<option value={optionValue(shown)}>{shown.attribute}</option>
					)}
					{attributes.map((attribute) => (
						<option key={attribute.key} value={`${ATTRIBUTE_PREFIX}${attribute.key}`}>
							{t('workspace.layersPanel.settings.label.option', {
								key: attribute.key,
								kind: t(`workspace.layersPanel.settings.label.kind.${attribute.kind}`),
							})}
						</option>
					))}
				</Select>
			)}
			{value !== undefined && layer.parentLayerId && (
				<button
					type="button"
					className="w-fit text-xs text-primary hover:underline"
					onClick={() => onChange(undefined)}
				>
					{t('workspace.layersPanel.settings.label.inherit')}
				</button>
			)}
		</div>
	)
}

// The Calque's rules with the label replaced (undefined = back to inherited);
// the other properties are kept as they are. No key left = null.
export function withLabelRule(
	current: LayerStyleRules | null,
	label: LabelRule | undefined,
): LayerStyleRules | null {
	const { label: _previous, ...others } = current ?? {}
	const rules = label === undefined ? others : { ...others, label }
	return Object.keys(rules).length > 0 ? rules : null
}

// The label being edited in the Calque's settings, and the rules to save.
export function useLabelDraft(layer: WireLayer, tree: WireLayerTree, link?: WireLayerLink) {
	const [value, setValue] = useState(layer.styleRules?.label)
	const attributes = useLayerAttributes(tree, layer.id, link)
	return {
		props: { layer, tree, attributes, linked: !!link, value, onChange: setValue },
		styleRules: () => withLabelRule(layer.styleRules, value),
	}
}
