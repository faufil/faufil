import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { ICON_COMPONENTS } from '@/components/icon-picker'
import type { AssetTypeRow, PoiTypeRow, ZoneTypeRow } from '@/components/type-dialogs'

import { PoiMarkerBadge } from '../poi-marker-badge'
import { PhoneSettingsRow } from './phone-settings-row'

// The Type catalogs' rows on a phone. Each desktop column becomes a part of the
// detail line, in the same order.

export function PhoneAssetTypeRow({
	assetType,
	count,
	menu,
}: {
	assetType: AssetTypeRow
	count: number
	menu: ReactNode
}) {
	const { t } = useTranslation()
	// An icon key from a newer app version falls back rather than render `undefined`.
	const Icon = ICON_COMPONENTS[assetType.icon] ?? ICON_COMPONENTS.Truck
	return (
		<PhoneSettingsRow
			leading={
				<span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted">
					<Icon className="size-4" />
				</span>
			}
			title={<span className="truncate">{assetType.name}</span>}
			detail={[
				t(`assetTypes.profileOptions.${assetType.profile}`),
				t('workspace.parametres.types.assetCount', { count }),
			].join(' · ')}
			trailing={menu}
		/>
	)
}

export function PhonePoiTypeRow({
	poiType,
	count,
	selected,
	onClick,
	menu,
}: {
	poiType: PoiTypeRow
	count: number
	selected: boolean
	onClick: (() => void) | undefined
	menu: ReactNode
}) {
	const { t } = useTranslation()
	return (
		<PhoneSettingsRow
			selected={selected}
			onClick={onClick}
			leading={
				<span className="scale-150 px-2">
					<PoiMarkerBadge poi={{ dangerous: false }} poiType={poiType} />
				</span>
			}
			title={<span className="truncate">{poiType.name}</span>}
			detail={
				<>
					{poiType.dangerous && (
						<span className="text-destructive">{t('poiTypes.dangerousDefault')} · </span>
					)}
					{t('workspace.parametres.types.poiCount', { count })}
				</>
			}
			trailing={menu}
		/>
	)
}

export function PhoneZoneTypeRow({
	zoneType,
	count,
	menu,
}: {
	zoneType: ZoneTypeRow
	count: number
	menu: ReactNode
}) {
	const { t } = useTranslation()
	const avoided = zoneType.defaultKind !== 'information'
	return (
		<PhoneSettingsRow
			leading={
				<span
					className="h-6 w-9 shrink-0 rounded-sm"
					style={{
						backgroundColor: zoneType.fillColor ?? 'transparent',
						border: `2px ${zoneType.strokeStyle} ${zoneType.strokeColor}`,
					}}
				/>
			}
			title={<span className="truncate">{zoneType.name}</span>}
			detail={
				<>
					<span className={avoided ? 'font-medium text-destructive' : undefined}>
						{t(avoided ? 'zoneTypes.routeEffect.avoided' : 'zoneTypes.routeEffect.none')}
					</span>
					{` · ${t('workspace.parametres.types.zoneCount', { count })}`}
				</>
			}
			trailing={menu}
		/>
	)
}
