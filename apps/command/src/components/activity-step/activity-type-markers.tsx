import type { ActivityAssetType, ActivityPoiType, ActivityZoneType } from '@faufil/domain'

import { ICON_COMPONENTS } from '@/components/icon-picker'
import { PoiMarkerBadge } from '@/pages/operation-workspace/poi-marker-badge'

// The marker of each kind of Type an Activity brings, as the Modèles show it. Shared by the
// Organization creation preview and « Ajouter depuis une activité ».
export function PoiTypeMarker({ poiType }: { poiType: ActivityPoiType }) {
	return (
		<span className="flex w-7 shrink-0 justify-center">
			<span className="scale-125">
				<PoiMarkerBadge poi={{ dangerous: poiType.dangerous }} poiType={poiType} />
			</span>
		</span>
	)
}

export function ZoneTypeSwatch({ zoneType }: { zoneType: ActivityZoneType }) {
	return (
		<span
			aria-hidden="true"
			className="h-5 w-8 shrink-0 rounded-sm"
			style={{
				backgroundColor: zoneType.fillColor ?? 'transparent',
				border: `2px ${zoneType.strokeStyle} ${zoneType.strokeColor}`,
			}}
		/>
	)
}

export function AssetTypeIcon({ assetType }: { assetType: ActivityAssetType }) {
	const Icon = ICON_COMPONENTS[assetType.icon] ?? ICON_COMPONENTS.MapPin
	return (
		<span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-foreground/5">
			<Icon aria-hidden="true" className="size-4" />
		</span>
	)
}
