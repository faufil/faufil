import {
	AlertTriangle,
	Crosshair,
	Flag,
	type LucideIcon,
	MoreHorizontal,
	Navigation,
	Pencil,
	Trash2,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { DistanceText } from '@/components/distance-text'
import { ICON_COMPONENTS } from '@/components/icon-picker'
import type { PoiTypeRow, ZoneTypeRow } from '@/components/type-dialogs'
import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

import type { PoiRow } from './dialogs'
import type { PoiPanelItem } from './poi-panel-filter'
import type { ZoneRow } from './zone-dialogs'

type RowPermissions = { canManage: boolean; isReadOnlyViewer: boolean }

// (§7) — the Crosshair + "…" combo revealed on hover,
// same grammar the Coordination panel's own Moyen row landed: a fresh gap in
// the trigger/menu for every row kind isn't worth generalizing beyond this shared
// wrapper, since the two callers' menu content differs entirely.
function RowActions({
	onLocate,
	canManage,
	isReadOnlyViewer,
	menuLabel,
	children,
}: {
	onLocate: () => void
	canManage: boolean
	// Hides the write menu entirely for an
	// Observateur; "Localiser" itself stays (a plain recenter, harmless read).
	isReadOnlyViewer: boolean
	menuLabel: string
	children: ReactNode
}) {
	const { t } = useTranslation()
	return (
		<div
			className={cn(
				'flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity',
				'group-hover/row:opacity-100 group-focus-within/row:opacity-100',
			)}
		>
			<Button
				variant="ghost"
				size="icon-xs"
				aria-label={t('workspace.equipes.locate')}
				onClick={(event) => {
					event.stopPropagation()
					onLocate()
				}}
			>
				<Crosshair />
			</Button>
			{!isReadOnlyViewer && (
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Button
							variant="ghost"
							size="icon-xs"
							aria-label={menuLabel}
							disabled={!canManage}
							onClick={(event) => event.stopPropagation()}
						>
							<MoreHorizontal />
						</Button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end" className="min-w-48">
						<DropdownMenuItem onSelect={onLocate} className="whitespace-nowrap">
							<Crosshair />
							{t('workspace.equipes.locate')}
						</DropdownMenuItem>
						{children}
					</DropdownMenuContent>
				</DropdownMenu>
			)}
		</div>
	)
}

export function GroupHeader({
	icon: Icon,
	label,
	count,
}: {
	icon: LucideIcon
	label: string
	count: number
}) {
	return (
		<div className="sticky top-0 z-10 flex items-center gap-1 bg-card/95 py-0.5 text-[0.7rem] font-semibold uppercase tracking-wide text-muted-foreground backdrop-blur">
			<Icon className="size-3" />
			{label}
			<span className="normal-case tracking-normal">({count})</span>
		</div>
	)
}

export function PoiItemRow({
	item,
	poi,
	poiType,
	canManage,
	isReadOnlyViewer,
	onLocate,
	onEditPoi,
	onAssignPoi,
	onDeletePoi,
	onToggleDangerous,
}: RowPermissions & {
	item: Extract<PoiPanelItem, { kind: 'poi' }>
	poi: PoiRow
	poiType: PoiTypeRow | undefined
	onLocate: (kind: 'poi' | 'zone', id: string) => void
	onEditPoi: (poi: PoiRow) => void
	onAssignPoi: (poi: PoiRow) => void
	onDeletePoi: (poi: PoiRow) => void
	onToggleDangerous: (poi: PoiRow) => void
}) {
	const { t } = useTranslation()
	// An unrecognized icon key (down-level app version, see @faufil/domain's
	// icon.ts) must fall back the same as a missing Type, never render `undefined`.
	const PoiTypeIcon = (poiType && ICON_COMPONENTS[poiType.icon]) ?? ICON_COMPONENTS.MapPin
	return (
		<div
			className={cn(
				'group/row flex items-center gap-2 rounded-md border px-2 py-1.5',
				item.inView ? 'border-transparent bg-muted' : 'border-border/70 bg-transparent',
			)}
		>
			<span
				className="flex size-6 shrink-0 items-center justify-center rounded"
				style={{ backgroundColor: poiType?.color ?? 'var(--muted-foreground)' }}
			>
				<PoiTypeIcon className="size-3.5 text-white" />
			</span>
			<div className="min-w-0 flex-1">
				<div className="flex items-center gap-1 text-sm">
					<span className="truncate font-medium">{poi.name}</span>
					{poi.dangerous && (
						<AlertTriangle
							className="size-3.5 shrink-0 text-warning"
							aria-label={t('workspace.poi.dangerous')}
						/>
					)}
					{/* Same badge shape as a raised Zone's "Levée" pill. */}
					{poi.temporary && (
						<span className="shrink-0 rounded bg-background px-1.5 py-0.5 text-xs text-muted-foreground">
							{t('workspace.poi.temporary')}
						</span>
					)}
				</div>
				<div className="flex items-center gap-1 text-xs text-muted-foreground">
					<span className="truncate">{poiType?.name}</span>
					{item.distanceMeters != null && (
						<DistanceText className="shrink-0" prefix="· " meters={item.distanceMeters} />
					)}
				</div>
				{/* read-only, derived; null (no geocoder, or a spot with no
				    address) shows nothing, no placeholder. */}
				{poi.address && <div className="truncate text-xs text-muted-foreground">{poi.address}</div>}
			</div>
			<RowActions
				onLocate={() => onLocate('poi', poi.id)}
				canManage={canManage}
				isReadOnlyViewer={isReadOnlyViewer}
				menuLabel={t('workspace.equipes.rowMenu')}
			>
				<DropdownMenuItem onSelect={() => onEditPoi(poi)} className="whitespace-nowrap">
					<Pencil />
					{t('common.edit')}
				</DropdownMenuItem>
				<DropdownMenuItem onSelect={() => onToggleDangerous(poi)} className="whitespace-nowrap">
					<AlertTriangle />
					{poi.dangerous ? t('workspace.poi.markSafe') : t('workspace.poi.markDangerous')}
				</DropdownMenuItem>
				<DropdownMenuItem onSelect={() => onAssignPoi(poi)} className="whitespace-nowrap">
					<Navigation />
					{t('workspace.poi.assignAsset')}
				</DropdownMenuItem>
				<DropdownMenuSeparator />
				<DropdownMenuItem
					variant="destructive"
					onSelect={() => onDeletePoi(poi)}
					className="whitespace-nowrap"
				>
					<Trash2 />
					{t('common.delete')}
				</DropdownMenuItem>
			</RowActions>
		</div>
	)
}

export function ZoneItemRow({
	item,
	zone,
	zoneType,
	canManage,
	isReadOnlyViewer,
	onLocate,
	onEditZone,
	onDeleteZone,
	onToggleRaised,
}: RowPermissions & {
	item: Extract<PoiPanelItem, { kind: 'zone' }>
	zone: ZoneRow
	zoneType: ZoneTypeRow | undefined
	onLocate: (kind: 'poi' | 'zone', id: string) => void
	onEditZone: (zone: ZoneRow) => void
	onDeleteZone: (zone: ZoneRow) => void
	onToggleRaised: (zone: ZoneRow) => void
}) {
	const { t } = useTranslation()
	const raised = zone.status === 'levé'
	return (
		<div
			className={cn(
				'group/row flex items-center gap-2 rounded-md border px-2 py-1.5',
				item.inView ? 'border-transparent bg-muted' : 'border-border/70 bg-transparent',
			)}
		>
			<span
				className="size-4 shrink-0 rounded-sm"
				style={{
					backgroundColor: zoneType?.fillColor ?? 'transparent',
					border: `2px ${zoneType?.strokeStyle === 'dashed' ? 'dashed' : 'solid'} ${zoneType?.strokeColor ?? 'var(--muted-foreground)'}`,
				}}
			/>
			<div className="min-w-0 flex-1">
				<div className="flex items-center gap-1 text-sm">
					<span
						className={cn('truncate font-medium', raised && 'text-muted-foreground line-through')}
					>
						{zone.name}
					</span>
					{raised && (
						<span className="shrink-0 rounded bg-background px-1.5 py-0.5 text-xs text-muted-foreground">
							{t('workspace.zone.raised')}
						</span>
					)}
				</div>
				<div className="flex items-center gap-1 text-xs text-muted-foreground">
					<span className="truncate">{zoneType?.name}</span>
					{item.distanceMeters != null && (
						<DistanceText className="shrink-0" prefix="· " meters={item.distanceMeters} />
					)}
				</div>
			</div>
			<RowActions
				onLocate={() => onLocate('zone', zone.id)}
				canManage={canManage}
				isReadOnlyViewer={isReadOnlyViewer}
				menuLabel={t('workspace.equipes.rowMenu')}
			>
				<DropdownMenuItem onSelect={() => onEditZone(zone)} className="whitespace-nowrap">
					<Pencil />
					{t('common.edit')}
				</DropdownMenuItem>
				<DropdownMenuItem onSelect={() => onToggleRaised(zone)} className="whitespace-nowrap">
					<Flag />
					{raised ? t('workspace.zone.reactivate') : t('workspace.zone.raise')}
				</DropdownMenuItem>
				<DropdownMenuSeparator />
				<DropdownMenuItem
					variant="destructive"
					onSelect={() => onDeleteZone(zone)}
					className="whitespace-nowrap"
				>
					<Trash2 />
					{t('common.delete')}
				</DropdownMenuItem>
			</RowActions>
		</div>
	)
}
