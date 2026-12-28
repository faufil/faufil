// Row type aliases and form controls shared across more than one Type category
// below (Asset/POI/Zone) — see the category files for the dialogs themselves.
// The Zone Type form lives in zone-type-form-fields.tsx, the delete confirmation
// in confirm-delete-type-dialog.tsx.

import type * as React from 'react'
import { useTranslation } from 'react-i18next'

import { Select } from '@/components/ui/select'
import type { RouterOutputs } from '@/lib/trpc'

export type AssetTypeTemplateRow = RouterOutputs['assetTypeTemplate']['list'][number]
export type AssetTypeRow = RouterOutputs['assetType']['list'][number]
export type PoiTypeTemplateRow = RouterOutputs['poiTypeTemplate']['list'][number]
export type PoiTypeRow = RouterOutputs['poiType']['list'][number]
export type ZoneTypeTemplateRow = RouterOutputs['zoneTypeTemplate']['list'][number]
export type ZoneTypeRow = RouterOutputs['zoneType']['list'][number]

export function ProfileSelect({
	id,
	...props
}: { id: string } & React.ComponentProps<typeof Select>) {
	const { t } = useTranslation()
	return (
		<Select id={id} {...props}>
			<option value="pedestrian">{t('assetTypes.profileOptions.pedestrian')}</option>
			<option value="vehicle">{t('assetTypes.profileOptions.vehicle')}</option>
			<option value="heavy_vehicle">{t('assetTypes.profileOptions.heavy_vehicle')}</option>
			<option value="nautical">{t('assetTypes.profileOptions.nautical')}</option>
			<option value="aerial">{t('assetTypes.profileOptions.aerial')}</option>
		</Select>
	)
}

export function StrokeStyleSelect({
	id,
	...props
}: { id: string } & React.ComponentProps<typeof Select>) {
	const { t } = useTranslation()
	return (
		<Select id={id} {...props}>
			<option value="solid">{t('zoneTypes.strokeStyleOptions.solid')}</option>
			<option value="dashed">{t('zoneTypes.strokeStyleOptions.dashed')}</option>
		</Select>
	)
}
