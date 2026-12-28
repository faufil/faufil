import { Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { FormField } from '@/components/form-field'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { LAYER_PALETTE } from '@/lib/layer-tree/palette'
import type { WireLayer } from '@/lib/layer-tree/types'
import { cn } from '@/lib/utils'

export type ImportDestination = 'layer' | 'poi-zones'

export interface ObjectsTarget {
	name: string
	parentLayerId: string | null
	color: string
}

// Step 3 (maquette 5) — where the objects go. Default: Objets in a new Calque
// (name, parent, color). The other destination hands the file to the POI and
// Zones lot wizard, unchanged. A source that is a Calque lié has no choice.
export function ImportDestinationStep({
	count,
	linked,
	poiAndZonesAvailable,
	destination,
	onDestinationChange,
	target,
	onTargetChange,
	layers,
}: {
	count: number
	linked: boolean
	poiAndZonesAvailable: boolean
	destination: ImportDestination
	onDestinationChange: (value: ImportDestination) => void
	target: ObjectsTarget
	onTargetChange: (value: ObjectsTarget) => void
	layers: WireLayer[]
}) {
	const { t } = useTranslation()
	const prefix = 'workspace.layersPanel.importWizard.destination'
	const asLayer = destination === 'layer'

	return (
		<div className="flex flex-col gap-3">
			<p className="text-sm font-medium">{t(`${prefix}.question`, { count })}</p>

			<div
				className={cn(
					'flex flex-col gap-3 rounded-lg border-2 p-4',
					asLayer ? 'border-primary bg-primary/5' : 'border-border',
				)}
			>
				<label className="flex cursor-pointer items-start gap-3">
					<input
						type="radio"
						name="import-destination"
						className="mt-1"
						checked={asLayer}
						onChange={() => onDestinationChange('layer')}
					/>
					<span>
						<span className="block text-sm font-medium">
							{t(linked ? `${prefix}.linkedTitle` : `${prefix}.layerTitle`)}
						</span>
						<span className="block text-sm text-muted-foreground">
							{t(linked ? `${prefix}.linkedBody` : `${prefix}.layerBody`, { count })}
						</span>
					</span>
				</label>
				{asLayer && (
					<div className="grid grid-cols-[1fr_1fr_auto] items-end gap-3 pl-7">
						<FormField id="import-layer-name" label={t(`${prefix}.name`)}>
							<Input
								id="import-layer-name"
								value={target.name}
								onChange={(event) => onTargetChange({ ...target, name: event.target.value })}
							/>
						</FormField>
						<FormField id="import-layer-parent" label={t(`${prefix}.parent`)}>
							<Select
								id="import-layer-parent"
								value={target.parentLayerId ?? ''}
								onChange={(event) =>
									onTargetChange({ ...target, parentLayerId: event.target.value || null })
								}
							>
								<option value="">{t(`${prefix}.root`)}</option>
								{layers.map((layer) => (
									<option key={layer.id} value={layer.id}>
										{layer.name}
									</option>
								))}
							</Select>
						</FormField>
						<fieldset className="flex flex-col gap-1.5">
							<legend className="text-sm font-medium">{t(`${prefix}.color`)}</legend>
							<div className="flex gap-1">
								{LAYER_PALETTE.map((swatch) => (
									<button
										key={swatch.value}
										type="button"
										aria-label={t('workspace.layersPanel.settings.colorOption', {
											name: t(`workspace.layersPanel.colors.${swatch.labelKey}`),
										})}
										aria-pressed={target.color === swatch.value}
										onClick={() => onTargetChange({ ...target, color: swatch.value })}
										className={cn(
											'size-6 rounded-md border-2',
											target.color === swatch.value ? 'border-foreground' : 'border-transparent',
										)}
										style={{ backgroundColor: swatch.value }}
									/>
								))}
							</div>
						</fieldset>
					</div>
				)}
			</div>

			{!linked && (
				<label
					className={cn(
						'flex items-start gap-3 rounded-lg border p-4',
						poiAndZonesAvailable ? 'cursor-pointer' : 'cursor-not-allowed opacity-60',
						!asLayer && 'border-2 border-primary bg-primary/5',
					)}
				>
					<input
						type="radio"
						name="import-destination"
						className="mt-1"
						disabled={!poiAndZonesAvailable}
						checked={!asLayer}
						onChange={() => onDestinationChange('poi-zones')}
					/>
					<span>
						<span className="block text-sm font-medium">{t(`${prefix}.poiTitle`)}</span>
						<span className="block text-sm text-muted-foreground">
							{t(poiAndZonesAvailable ? `${prefix}.poiBody` : `${prefix}.poiUnavailable`)}
						</span>
					</span>
				</label>
			)}

			<p className="flex items-center gap-2 text-xs text-muted-foreground">
				<Users className="size-3.5" />
				{t(`${prefix}.visibleForAll`)}
			</p>
		</div>
	)
}
