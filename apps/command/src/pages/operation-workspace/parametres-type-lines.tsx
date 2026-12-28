import type { ZoneKind } from '@faufil/domain'
import { Route, RouteOff } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { ICON_COMPONENTS } from '@/components/icon-picker'
import type { AssetTypeRow, PoiTypeRow, ZoneTypeRow } from '@/components/type-dialogs'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

import { PhoneAssetTypeRow, PhonePoiTypeRow, PhoneZoneTypeRow } from './phone/phone-type-rows'
import { PoiMarkerBadge } from './poi-marker-badge'

// One line of each Type list of the Operation settings: the desktop's columns, or on a
// phone the same values in a detail line.

// One row of a Type list: marker, name (and badges), then the page's own columns.
export function TypeRow({
	marker,
	name,
	children,
	selected,
	onClick,
}: {
	marker: ReactNode
	name: ReactNode
	children: ReactNode
	selected?: boolean
	onClick?: () => void
}) {
	return (
		// biome-ignore lint/a11y/useKeyWithClickEvents: the row's ⋯ menu carries the same action
		<div
			className={cn(
				'flex items-center gap-3 py-2.5 pr-3',
				selected && 'bg-accent',
				onClick && 'cursor-pointer',
			)}
			onClick={onClick}
		>
			{marker}
			<div className="flex min-w-0 flex-1 items-center gap-2 text-sm font-medium">{name}</div>
			{children}
		</div>
	)
}

export const COLUMN = 'w-36 shrink-0 text-sm text-muted-foreground'

interface LineProps {
	count: number
	menu: ReactNode
	compact: boolean
}

export function AssetTypeLine({
	assetType,
	count,
	menu,
	compact,
}: LineProps & { assetType: AssetTypeRow }) {
	const { t } = useTranslation()
	if (compact) return <PhoneAssetTypeRow assetType={assetType} count={count} menu={menu} />
	// An icon key from a newer app version falls back rather than render `undefined`.
	const Icon = ICON_COMPONENTS[assetType.icon] ?? ICON_COMPONENTS.Truck
	return (
		<TypeRow
			marker={
				<span className="flex size-9 items-center justify-center rounded-md bg-muted">
					<Icon className="size-4" />
				</span>
			}
			name={assetType.name}
		>
			<span className={cn(COLUMN, 'flex items-center gap-1.5')}>
				<Route className="size-3.5" />
				{t(`assetTypes.profileOptions.${assetType.profile}`)}
			</span>
			<span className="w-28 shrink-0 text-sm text-muted-foreground">
				{t('workspace.parametres.types.assetCount', { count })}
			</span>
			<span className="w-8">{menu}</span>
		</TypeRow>
	)
}

export function PoiTypeLine({
	poiType,
	count,
	menu,
	compact,
	selected,
	onClick,
}: LineProps & { poiType: PoiTypeRow; selected: boolean; onClick: (() => void) | undefined }) {
	const { t } = useTranslation()
	if (compact) return <PhonePoiTypeRow {...{ poiType, count, menu, selected, onClick }} />
	return (
		<TypeRow
			selected={selected}
			onClick={onClick}
			marker={
				<span className="scale-150 px-2">
					<PoiMarkerBadge poi={{ dangerous: false }} poiType={poiType} />
				</span>
			}
			name={
				<>
					<span className="truncate">{poiType.name}</span>
					{poiType.dangerous && (
						<Badge variant="secondary" className="bg-destructive/10 text-destructive">
							{t('poiTypes.dangerousDefault')}
						</Badge>
					)}
				</>
			}
		>
			<span className="w-20 shrink-0 text-sm text-muted-foreground">
				{t('workspace.parametres.types.poiCount', { count })}
			</span>
			<span className="w-8">{menu}</span>
		</TypeRow>
	)
}

export function ZoneTypeLine({
	zoneType,
	count,
	menu,
	compact,
}: LineProps & { zoneType: ZoneTypeRow }) {
	const { t } = useTranslation()
	if (compact) return <PhoneZoneTypeRow zoneType={zoneType} count={count} menu={menu} />
	return (
		<TypeRow
			marker={
				<span
					className="h-6 w-9 shrink-0 rounded-sm"
					style={{
						backgroundColor: zoneType.fillColor ?? 'transparent',
						border: `2px ${zoneType.strokeStyle} ${zoneType.strokeColor}`,
					}}
				/>
			}
			name={zoneType.name}
		>
			<ZoneRouteEffectCell kind={zoneType.defaultKind} />
			<span className="w-28 shrink-0 text-sm text-muted-foreground">
				{t('workspace.parametres.types.zoneCount', { count })}
			</span>
			<span className="w-8">{menu}</span>
		</TypeRow>
	)
}

// What a Zone Type does to routes, in a list. "Contournée", never "Interdite":
// the Type itself is often named that already.
export function ZoneRouteEffectCell({ kind, className }: { kind: ZoneKind; className?: string }) {
	const { t } = useTranslation()
	if (kind === 'information')
		return <span className={cn(COLUMN, className)}>{t('zoneTypes.routeEffect.none')}</span>
	return (
		<span
			className={cn(COLUMN, 'flex items-center gap-1.5 font-medium text-destructive', className)}
		>
			<RouteOff className="size-3.5" />
			{t('zoneTypes.routeEffect.avoided')}
		</span>
	)
}
