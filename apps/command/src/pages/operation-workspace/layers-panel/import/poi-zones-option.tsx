import { useTranslation } from 'react-i18next'

import type { PoiZonesRefusal } from '@/lib/poi-zones-refusal'
import { cn } from '@/lib/utils'

// The « Des POI et des Zones » destination: greyed out with its reason when the lot
// cannot take the source.
export function PoiZonesOption({
	refusal,
	count,
	selected,
	onSelect,
}: {
	refusal: PoiZonesRefusal | null
	count: number
	selected: boolean
	onSelect: () => void
}) {
	const { t, i18n } = useTranslation()
	const prefix = 'workspace.layersPanel.importWizard.destination'
	const poiAvailable = refusal === null
	return (
		<label
			className={cn(
				'flex items-start gap-3 rounded-lg border p-4',
				poiAvailable ? 'cursor-pointer' : 'cursor-not-allowed opacity-60',
				selected && 'border-2 border-primary bg-primary/5',
			)}
		>
			<input
				type="radio"
				name="import-destination"
				className="mt-1"
				disabled={!poiAvailable}
				checked={selected}
				onChange={onSelect}
			/>
			<span>
				<span className="block text-sm font-medium">{t(`${prefix}.poiTitle`)}</span>
				<span className="block text-sm text-muted-foreground">
					{poiAvailable
						? t(`${prefix}.poiBody`)
						: t(`${prefix}.poiRefusal.${refusal}`, {
								total: count.toLocaleString(i18n.language),
							})}
				</span>
			</span>
		</label>
	)
}
