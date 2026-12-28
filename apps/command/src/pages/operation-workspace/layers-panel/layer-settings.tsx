import { DEFAULT_LAYER_STYLE, resolveLayerStyle } from '@faufil/domain'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import type { LayerStylePreview } from '@/lib/layer-tree/calque-focus'
import { LAYER_PALETTE } from '@/lib/layer-tree/palette'
import type { WireLayer as Layer, WireLayerTree as LayerTree } from '@/lib/layer-tree/types'
import { cn } from '@/lib/utils'

import { LayerClassSetting } from './layer-class-setting'
import { LayerIconSetting, useIconDraft } from './layer-icon-setting'
import { LayerLabelSetting, useLabelDraft } from './layer-label-setting'
import { LayerSizeSetting, useSizeDraft } from './layer-size-setting'
import type { WireLayerLink } from './linked/use-layer-links'
import { useClassDrafts } from './use-class-drafts'
import { useStylePreview } from './use-style-preview'

// Maquette 12 — one Calque's name, style and « affiché pour tout le monde ». A style
// left untouched stays inherited (null), so a sub-Calque keeps following its parent.
export type LayerSettingsValues = Omit<LayerStylePreview, 'id'> & {
	name: string
	defaultVisible: boolean
}

interface LayerSettingsProps {
	layer: Layer
	tree: LayerTree
	link?: WireLayerLink
	saving: boolean
	onBack: () => void
	onSave: (values: LayerSettingsValues) => void
	onPreview?: Parameters<typeof useStylePreview>[0]
}

export function LayerSettings(props: LayerSettingsProps) {
	const { layer, tree, link, saving, onBack, onSave, onPreview } = props
	const { t } = useTranslation()
	const parent = tree.layers.find((candidate) => candidate.id === layer.parentLayerId)
	const inherited = parent ? resolveLayerStyle(tree.layers, parent.id) : DEFAULT_LAYER_STYLE
	const [name, setName] = useState(layer.name)
	const [color, setColor] = useState(layer.color)
	const [strokeWidth, setStrokeWidth] = useState(layer.strokeWidth)
	const [fillOpacity, setFillOpacity] = useState(layer.fillOpacity)
	const [defaultVisible, setDefaultVisible] = useState(layer.defaultVisible)
	const labelDraft = useLabelDraft(layer, tree, link)
	const objectCount = tree.features.filter((feature) => feature.layerId === layer.id).length
	const shownColor = color ?? inherited.color
	const shownStroke = strokeWidth ?? inherited.strokeWidth
	const shownFill = fillOpacity ?? inherited.fillOpacity
	const classDrafts = useClassDrafts({
		...labelDraft.props,
		link,
		color: { own: color, shown: shownColor, set: setColor },
		opacity: { own: fillOpacity, shown: shownFill, set: setFillOpacity },
	})
	const sizeDraft = useSizeDraft({ ...labelDraft.props, link })
	const iconDraft = useIconDraft({ ...labelDraft.props, link })
	const trimmed = name.trim()
	const styleRules = iconDraft.apply(sizeDraft.apply(classDrafts.apply(labelDraft.styleRules())))
	useStylePreview(onPreview, { id: layer.id, color, strokeWidth, fillOpacity, styleRules })

	return (
		<div className="flex h-full flex-col" data-testid="layer-settings">
			<div className="flex flex-col gap-1 border-b px-4 py-3">
				<button
					type="button"
					onClick={onBack}
					className="flex w-fit items-center gap-1 text-xs text-primary hover:underline"
				>
					<ArrowLeft className="size-3.5" />
					{t('workspace.layersPanel.settings.back')}
				</button>
				<h2 className="text-sm font-semibold">
					{t('workspace.layersPanel.settings.title', { name: layer.name })}
				</h2>
				<p className="text-xs text-muted-foreground">
					{parent
						? t('workspace.layersPanel.settings.subtitle', {
								count: objectCount,
								parent: parent.name,
							})
						: t('workspace.layersPanel.settings.subtitleRoot', { count: objectCount })}
				</p>
			</div>

			<div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
				<div className="flex flex-col gap-1.5">
					<Label htmlFor="layer-settings-name">{t('workspace.layersPanel.settings.name')}</Label>
					<Input
						id="layer-settings-name"
						value={name}
						maxLength={120}
						onChange={(event) => setName(event.target.value)}
					/>
				</div>

				<LayerLabelSetting {...labelDraft.props} />

				<LayerClassSetting {...classDrafts.color}>
					<div className="flex flex-wrap gap-2">
						{LAYER_PALETTE.map((swatch) => {
							const label = t(`workspace.layersPanel.colors.${swatch.labelKey}`)
							return (
								<button
									key={swatch.value}
									type="button"
									aria-label={t('workspace.layersPanel.settings.colorOption', { name: label })}
									aria-pressed={shownColor === swatch.value && color !== null}
									onClick={() => setColor(swatch.value)}
									className={cn(
										'size-7 rounded-md ring-offset-2',
										color === swatch.value && 'ring-2 ring-foreground',
									)}
									style={{ backgroundColor: swatch.value }}
								/>
							)
						})}
						{color !== null && (
							<button
								type="button"
								className="text-xs text-primary hover:underline"
								onClick={() => setColor(null)}
							>
								{t('workspace.layersPanel.settings.colorInherited')}
							</button>
						)}
					</div>
				</LayerClassSetting>

				<LayerClassSetting {...classDrafts.opacity}>
					<div className="flex items-center gap-3">
						<Slider
							min={0}
							max={100}
							step={1}
							value={[shownFill]}
							onValueChange={([value]) => setFillOpacity(value ?? null)}
						/>
						<span className="shrink-0 text-xs whitespace-nowrap tabular-nums">{shownFill} %</span>
					</div>
				</LayerClassSetting>

				{sizeDraft.props && <LayerSizeSetting {...sizeDraft.props} />}
				{iconDraft.props && <LayerIconSetting {...iconDraft.props} />}

				<div className="flex flex-col gap-1.5">
					<Label>{t('workspace.layersPanel.settings.stroke', { value: shownStroke })}</Label>
					<Slider
						min={1}
						max={20}
						step={1}
						value={[shownStroke]}
						onValueChange={([value]) => setStrokeWidth(value ?? null)}
					/>
				</div>

				<p className="text-xs text-muted-foreground">
					{t('workspace.layersPanel.settings.inheritNote')}
				</p>

				<div className="flex items-start gap-3 border-t pt-4">
					<Switch
						id="layer-settings-visible"
						checked={defaultVisible}
						onCheckedChange={setDefaultVisible}
					/>
					<div className="flex flex-col gap-1">
						<Label htmlFor="layer-settings-visible">
							{t('workspace.layersPanel.settings.visibleForAll')}
						</Label>
						<p className="text-xs text-muted-foreground">
							{t('workspace.layersPanel.settings.visibleForAllHelp')}
						</p>
					</div>
				</div>
			</div>

			<div className="flex justify-end gap-2 border-t px-4 py-3">
				<Button type="button" variant="outline" onClick={onBack}>
					{t('workspace.layersPanel.settings.cancel')}
				</Button>
				<Button
					type="button"
					disabled={saving || !trimmed}
					onClick={() =>
						onSave({ name: trimmed, color, strokeWidth, fillOpacity, styleRules, defaultVisible })
					}
				>
					{t('workspace.layersPanel.settings.save')}
				</Button>
			</div>
		</div>
	)
}
