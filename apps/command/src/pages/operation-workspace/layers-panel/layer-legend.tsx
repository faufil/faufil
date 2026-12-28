import {
	type LegendBlock,
	type LegendEntry,
	type LegendLabel,
	attributesFromTilestats,
	layerLegend,
	setsStyleByAttribute,
} from '@faufil/domain'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { ICON_COMPONENTS } from '@/components/icon-components'
import type { LayerRow } from '@/lib/layer-tree/tree'
import type { WireLayer, WireLayerTree } from '@/lib/layer-tree/types'

import { useLayerLinks } from './linked/use-layer-links'
import { useLinkedMetadata } from './use-layer-attributes'

// Planche v3-legende — the legend of a Calque styled by an
// attribute, read from its style: under the unfolded Calque in the Calques tab
// and the map's window, and read-only on the public link. Nothing for a fixed or
// inherited style. Every color comes with its text, never on its own. A Calque
// with nothing to unfold (a Calque lié) shows it right away.
export function LayerRowLegend({
	row,
	tree,
	indent,
}: {
	row: LayerRow
	tree: WireLayerTree
	// Left padding in px, to line up with the row above.
	indent: number
}) {
	if (row.kind !== 'layer' || (row.expandable && !row.expanded)) return null
	return <LayerLegend tree={tree} layer={row.layer} indent={indent} />
}

interface LayerLegendProps {
	tree: WireLayerTree
	layer: WireLayer
	indent: number
}

// A Calque with no rule of its own by an attribute has no legend: nothing is read.
export function LayerLegend(props: LayerLegendProps) {
	return setsStyleByAttribute(props.layer.styleRules) ? <LegendBody {...props} /> : null
}

function LegendBody({ tree, layer, indent }: LayerLegendProps) {
	const { t } = useTranslation()
	// The query is shared: every legend reads the same list.
	const link = useLayerLinks(layer.operationId).get(layer.id)
	const metadata = useLinkedMetadata(link)
	const blocks = useMemo(
		() =>
			layerLegend({
				layers: tree.layers,
				features: tree.features,
				layerId: layer.id,
				linkedAttributes: link ? attributesFromTilestats(metadata) : undefined,
			}),
		[tree, layer.id, link, metadata],
	)
	if (blocks.length === 0) return null

	return (
		<section
			aria-label={t('workspace.layersPanel.row.legendOf', { name: layer.name })}
			data-testid={`layer-legend-${layer.id}`}
			className="flex flex-col gap-2.5 pt-0.5 pr-3 pb-2"
			style={{ paddingLeft: indent }}
		>
			{blocks.map((block, index) => (
				<Block key={`${block.attribute}-${index}`} block={block} />
			))}
		</section>
	)
}

function useFormat() {
	const { i18n } = useTranslation()
	const format = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 })
	return (value: number) => format.format(value)
}

function Block({ block }: { block: LegendBlock }) {
	return (
		<div className="flex flex-col gap-1">
			<p className="text-xs text-muted-foreground">{block.attribute}</p>
			{block.kind === 'list' && <EntryList entries={block.entries} />}
			{block.kind === 'gradient' && <GradientBar block={block} />}
			{block.kind === 'sizes' && <SizeDiscs block={block} />}
		</div>
	)
}

function EntryList({ entries }: { entries: LegendEntry[] }) {
	const label = useLabel()
	return (
		<ul className="flex flex-col gap-0.5">
			{entries.map((entry) => {
				const text = label(entry.label)
				return (
					<li key={text} className="flex items-center gap-2 text-xs">
						<Mark entry={entry} />
						<span className="truncate">{text}</span>
					</li>
				)
			})}
		</ul>
	)
}

function useLabel() {
	const { t } = useTranslation()
	const format = useFormat()
	return (label: LegendLabel): string => {
		if (label.kind === 'value') return label.value
		if (label.kind === 'other') return t('workspace.layersPanel.settings.classes.otherUnknown')
		if (label.kind === 'none') return t('workspace.layersPanel.settings.classes.none')
		return t('workspace.layersPanel.settings.steps.range', {
			from: format(label.from),
			to: format(label.to),
		})
	}
}

// A fill opacity as the two hex digits of an 8-digit color.
function withOpacity(color: string, opacity: number | undefined): string {
	if (opacity === undefined) return color
	const alpha = Math.round((Math.min(100, Math.max(0, opacity)) / 100) * 255)
	return `${color}${alpha.toString(16).padStart(2, '0')}`
}

function Mark({ entry }: { entry: LegendEntry }) {
	// An icon class: the white icon in its colored disc, as on the map.
	if (entry.icon !== undefined) {
		const Icon = entry.icon ? ICON_COMPONENTS[entry.icon] : null
		return (
			<span
				aria-hidden="true"
				data-icon={entry.icon ?? undefined}
				className="flex size-4 shrink-0 items-center justify-center rounded-full"
				style={{ backgroundColor: entry.color }}
			>
				{Icon && <Icon className="size-2.5 text-white" strokeWidth={3} />}
			</span>
		)
	}
	// The outline keeps a faint opacity readable.
	return (
		<span
			aria-hidden="true"
			className="size-3 shrink-0 rounded-full border"
			style={{
				backgroundColor: withOpacity(entry.color, entry.opacity),
				borderColor: entry.color,
			}}
		/>
	)
}

function GradientBar({ block }: { block: Extract<LegendBlock, { kind: 'gradient' }> }) {
	const format = useFormat()
	const from = withOpacity(block.from.color, block.from.opacity)
	const to = withOpacity(block.to.color, block.to.opacity)
	return (
		<>
			<div
				aria-hidden="true"
				className="h-2.5 w-40 rounded-sm border"
				style={{ backgroundImage: `linear-gradient(to right, ${from}, ${to})` }}
			/>
			<div className="flex w-40 justify-between text-xs tabular-nums">
				<span>{format(block.min)}</span>
				<span>{format(block.max)}</span>
			</div>
			{block.none && <EntryList entries={[block.none]} />}
		</>
	)
}

function SizeDiscs({ block }: { block: Extract<LegendBlock, { kind: 'sizes' }> }) {
	const format = useFormat()
	return (
		<ul className="flex items-end gap-3">
			{block.discs.map((disc) => (
				<li key={disc.value} className="flex flex-col items-center gap-1 text-xs tabular-nums">
					<span
						aria-hidden="true"
						className="rounded-full border border-muted-foreground/60 bg-muted-foreground/30"
						style={{ width: disc.radius * 2, height: disc.radius * 2 }}
					/>
					{format(disc.value)}
				</li>
			))}
		</ul>
	)
}
