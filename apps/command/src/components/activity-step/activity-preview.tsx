import type {
	Activity,
	ActivityAssetType,
	ActivityLocale,
	ActivityPoiType,
	ActivityZoneType,
} from '@faufil/domain'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import { AssetTypeIcon, PoiTypeMarker, ZoneTypeSwatch } from './activity-type-markers'

// The Types an Activity brings, as the Modèles show them (maquette
// docs/design-refs/2348-activites, planches 01 à 04): POI with their marker, zones with their
// stroke and « Contournée », assets with their icon.
export function ActivityPreview({
	activity,
	locale,
	showTitle,
	className,
}: {
	activity: Activity
	locale: ActivityLocale
	showTitle: boolean
	className?: string
}) {
	const { t } = useTranslation()
	const name = activity.name[locale]
	return (
		<section
			aria-label={t('activityStep.previewLabel', { name })}
			className={cn('flex flex-col gap-5', className)}
		>
			{showTitle && <h2 className="font-heading text-xl font-semibold">{name}</h2>}
			<TypeList title={t('activityStep.poiTypes')} count={activity.poiTypes.length}>
				{activity.poiTypes.map((poiType) => (
					<PoiItem key={poiType.key} poiType={poiType} locale={locale} />
				))}
			</TypeList>
			<TypeList title={t('activityStep.zoneTypes')} count={activity.zoneTypes.length}>
				{activity.zoneTypes.map((zoneType) => (
					<ZoneItem key={zoneType.key} zoneType={zoneType} locale={locale} />
				))}
			</TypeList>
			<TypeList title={t('activityStep.assetTypes')} count={activity.assetTypes.length}>
				{activity.assetTypes.map((assetType) => (
					<AssetItem key={assetType.key} assetType={assetType} locale={locale} />
				))}
			</TypeList>
		</section>
	)
}

function TypeList({
	title,
	count,
	children,
}: { title: string; count: number; children: ReactNode }) {
	return (
		<section className="flex flex-col gap-3">
			<h3 className="text-sm font-medium">
				{title} <span className="font-normal text-muted-foreground">{count}</span>
			</h3>
			<ul className="grid grid-cols-2 gap-x-4 gap-y-3">{children}</ul>
		</section>
	)
}

function PoiItem({ poiType, locale }: { poiType: ActivityPoiType; locale: ActivityLocale }) {
	return (
		<li className="flex items-center gap-3">
			<PoiTypeMarker poiType={poiType} />
			<span>{poiType.name[locale]}</span>
		</li>
	)
}

function ZoneItem({ zoneType, locale }: { zoneType: ActivityZoneType; locale: ActivityLocale }) {
	const { t } = useTranslation()
	return (
		<li className="flex items-center gap-3">
			<ZoneTypeSwatch zoneType={zoneType} />
			<span className="flex flex-col">
				<span>{zoneType.name[locale]}</span>
				{zoneType.defaultKind === 'interdite' && (
					<span className="text-xs text-destructive">{t('zoneTypes.routeEffect.avoided')}</span>
				)}
			</span>
		</li>
	)
}

function AssetItem({
	assetType,
	locale,
}: { assetType: ActivityAssetType; locale: ActivityLocale }) {
	return (
		<li className="flex items-center gap-3">
			<AssetTypeIcon assetType={assetType} />
			<span>{assetType.name[locale]}</span>
		</li>
	)
}
