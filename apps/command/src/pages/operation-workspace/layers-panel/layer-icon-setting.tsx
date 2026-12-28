import {
	type ClassedIconRule,
	type IconName,
	type IconRule,
	type LayerAttribute,
	type LayerStyleRules,
	iconClassRule,
	knownIcon,
	resolveStyleRule,
} from '@faufil/domain'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ICON_COMPONENTS } from '@/components/icon-components'
import { IconPickerGrid } from '@/components/icon-picker-grid'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { type ClassCounts, countClasses } from '@/lib/layer-tree/class-counts'
import type { WireLayer, WireLayerTree } from '@/lib/layer-tree/types'
import { cn } from '@/lib/utils'

import { AttributeSelect } from './layer-number-setting'
import { useHasPoints } from './layer-size-setting'
import type { WireLayerLink } from './linked/use-layer-links'

const HEADING_ID = 'layer-icon-heading'

interface LayerIconSettingProps {
	// The rule the Calque follows now, its own or inherited.
	rule: IconRule
	// The Calque sets the icon itself (else it follows its parent).
	explicit: boolean
	canInherit: boolean
	// Only text attributes give classes.
	attributes: LayerAttribute[]
	// Objets per class; null for a Calque lié (the PMTiles lists no count).
	counts: (rule: ClassedIconRule) => ClassCounts | null
	onChange: (rule: IconRule | undefined) => void
}

// « Icône » : Aucune, Fixe (one icon for every point), or
// one icon per class of a text attribute, the classes of the color. No class
// has an icon until one is chosen. Shown only when the Calque has points.
export function LayerIconSetting(props: LayerIconSettingProps) {
	const { rule, explicit, canInherit, attributes, counts, onChange } = props
	const { t } = useTranslation()
	const first = attributes[0]
	const modes = [
		{ key: 'none', active: rule.mode === 'none', next: (): IconRule => ({ mode: 'none' }) },
		{
			key: 'fixed',
			active: rule.mode === 'fixed',
			next: (): IconRule => ({ mode: 'fixed', icon: 'MapPin' }),
		},
		{
			key: 'byAttribute',
			active: rule.mode === 'classes',
			next: () => first && iconClassRule(first.key, first.values, rule),
		},
	] as const

	return (
		<div className="flex flex-col gap-1.5" data-testid="layer-icon-setting">
			<div className="flex items-center justify-between gap-2">
				<Label id={HEADING_ID}>{t('workspace.layersPanel.settings.icon.title')}</Label>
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
							{t(`workspace.layersPanel.settings.icon.${mode.key}`)}
						</button>
					))}
				</div>
			</div>
			{rule.mode === 'fixed' && (
				<IconSlot
					label={t('workspace.layersPanel.settings.icon.choose')}
					icon={rule.icon}
					onChange={(icon) => icon && onChange({ mode: 'fixed', icon })}
				/>
			)}
			{rule.mode === 'classes' && (
				<IconClassList
					rule={rule}
					attributes={attributes}
					counts={counts(rule)}
					onChange={onChange}
				/>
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

function IconClassList(props: {
	rule: ClassedIconRule
	attributes: LayerAttribute[]
	counts: ClassCounts | null
	onChange: (rule: IconRule) => void
}) {
	const { rule, attributes, counts, onChange } = props
	const { t } = useTranslation()
	const attribute = attributes.find((entry) => entry.key === rule.attribute)
	const pick = (key: string) => {
		const values = attributes.find((entry) => entry.key === key)?.values ?? []
		onChange(iconClassRule(key, values, rule))
	}
	const setIcon = (slot: number | 'other', icon: IconName | null) =>
		onChange(
			slot === 'other'
				? { ...rule, other: icon }
				: {
						...rule,
						classes: rule.classes.map((entry, index) =>
							index === slot ? { ...entry, icon } : entry,
						),
					},
		)
	const rows = rule.classes.map((entry, index) => ({
		slot: index as number | 'other',
		label: entry.value,
		icon: entry.icon,
		count: counts?.perClass[index] ?? null,
	}))
	// « Autres » is left out when no Objet falls in it; always there for a Calque lié.
	if (!counts || counts.otherObjects > 0) {
		rows.push({
			slot: 'other',
			label: counts
				? t('workspace.layersPanel.settings.classes.other', { count: counts.otherValues })
				: t('workspace.layersPanel.settings.classes.otherUnknown'),
			icon: rule.other,
			count: counts?.otherObjects ?? null,
		})
	}

	return (
		<div className="flex flex-col gap-1.5">
			<AttributeSelect
				headingId={HEADING_ID}
				value={rule.attribute}
				attributes={attributes}
				onChange={pick}
			/>
			<ul className="flex flex-col gap-1" data-testid="layer-icon-classes">
				{rows.map((row) => (
					<li key={String(row.slot)} className="flex items-center gap-2 text-sm">
						<IconSlot
							label={t('workspace.layersPanel.settings.icon.of', { value: row.label })}
							icon={row.icon}
							removable
							onChange={(icon) => setIcon(row.slot, icon)}
						/>
						<span className="min-w-0 flex-1 truncate">{row.label}</span>
						{row.count !== null && (
							<span className="text-xs text-muted-foreground tabular-nums">{row.count}</span>
						)}
					</li>
				))}
			</ul>
			<div className="flex items-center justify-between gap-2">
				<span className="text-xs text-muted-foreground">
					{attribute?.truncated ? t('workspace.layersPanel.settings.classes.tooMany') : null}
				</span>
				<Button type="button" variant="outline" size="sm" onClick={() => pick(rule.attribute)}>
					{t('workspace.layersPanel.settings.classes.recompute')}
				</Button>
			</div>
		</div>
	)
}

// A button showing the icon (empty when none, or when the icon left the
// catalog), opening the icon picker.
function IconSlot(props: {
	label: string
	icon: string | null
	removable?: boolean
	onChange: (icon: IconName | null) => void
}) {
	const { label, removable, onChange } = props
	const { t } = useTranslation()
	const [open, setOpen] = useState(false)
	const icon = knownIcon(props.icon)
	const Icon = icon ? ICON_COMPONENTS[icon] : null
	const choose = (next: IconName | null) => {
		onChange(next)
		setOpen(false)
	}
	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<Button
					type="button"
					variant="outline"
					size="icon"
					className={cn('size-7 shrink-0', !Icon && 'border-dashed')}
					aria-label={label}
					data-icon={icon ?? ''}
				>
					{Icon && <Icon />}
				</Button>
			</PopoverTrigger>
			<PopoverContent className="flex max-h-[min(28rem,var(--radix-popover-content-available-height,28rem))] w-80 flex-col gap-2">
				<IconPickerGrid value={icon} onChoose={choose} />
				{removable && icon && (
					<Button type="button" variant="ghost" size="sm" onClick={() => choose(null)}>
						{t('workspace.layersPanel.settings.icon.remove')}
					</Button>
				)}
			</PopoverContent>
		</Popover>
	)
}

// The Calque's rules with the icon replaced (undefined = back to inherited).
export function withIconRule(
	current: LayerStyleRules | null,
	icon: IconRule | undefined,
): LayerStyleRules | null {
	const { icon: _previous, ...others } = current ?? {}
	const rules = icon === undefined ? others : { ...others, icon }
	return Object.keys(rules).length > 0 ? rules : null
}

// « Icône » being edited in a Calque's settings; `props` is null when the
// Calque has no point.
export function useIconDraft(args: {
	layer: WireLayer
	tree: WireLayerTree
	link?: WireLayerLink
	attributes: LayerAttribute[]
}) {
	const { layer, tree, link, attributes } = args
	const [value, setValue] = useState(layer.styleRules?.icon)
	const hasPoints = useHasPoints(layer, tree, link)
	const parentId = layer.parentLayerId
	const inherited: IconRule = parentId
		? resolveStyleRule(tree.layers, parentId, 'icon')
		: { mode: 'none' }
	const props: LayerIconSettingProps = {
		rule: value ?? inherited,
		explicit: value !== undefined,
		canInherit: !!parentId,
		attributes: attributes.filter((entry) => entry.kind === 'text'),
		counts: link ? () => null : (rule) => countClasses(tree, layer.id, rule),
		// « Aucune » at the root is the same as nothing set.
		onChange: (rule) => setValue(rule?.mode === 'none' && !parentId ? undefined : rule),
	}
	return {
		props: hasPoints ? props : null,
		apply: (current: LayerStyleRules | null) => withIconRule(current, value),
	}
}
