import { AlertTriangle, Flag, Navigation, Pencil, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { DistanceText } from '@/components/distance-text'
import { ICON_COMPONENTS } from '@/components/icon-picker'
import type { PoiTypeRow, ZoneTypeRow } from '@/components/type-dialogs'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import type { PoiPanelProps } from '../poi-panel'
import type { PoiPanelItem } from '../poi-panel-filter'
import type { PoiPanelData } from '../use-poi-panel-data'

type Gestures = Pick<
	PoiPanelProps,
	| 'canManage'
	| 'isReadOnlyViewer'
	| 'onEditPoi'
	| 'onAssignPoi'
	| 'onDeletePoi'
	| 'onEditZone'
	| 'onDeleteZone'
	| 'onLocate'
> &
	Pick<PoiPanelData, 'toggleDangerous' | 'toggleRaised'>

// One line per point or Zone on a phone. Touching it frames the map on it and
// opens its actions under it: the entries of the desktop's « ⋯ » menu, as buttons.
export function PhonePoiRow({
	item,
	poiType,
	zoneType,
	open,
	onToggle,
	gestures,
}: {
	item: PoiPanelItem
	poiType: PoiTypeRow | undefined
	zoneType: ZoneTypeRow | undefined
	open: boolean
	onToggle: () => void
	gestures: Gestures
}) {
	const { t } = useTranslation()
	const entity = item.kind === 'poi' ? item.poi : item.zone
	const raised = item.kind === 'zone' && item.zone.status === 'levé'
	const typeName = item.kind === 'poi' ? poiType?.name : zoneType?.name
	return (
		<div data-testid="phone-poi-row" className={cn('border-b', open && 'bg-muted/50')}>
			<button
				type="button"
				aria-expanded={open}
				onClick={() => {
					if (!open) gestures.onLocate(item.kind, entity.id)
					onToggle()
				}}
				className="flex min-h-15 w-full items-center gap-3 px-4 py-2 text-left outline-none focus-visible:bg-accent"
			>
				{item.kind === 'poi' ? <PoiTile poiType={poiType} /> : <ZoneTile zoneType={zoneType} />}
				<span className="min-w-0 flex-1">
					<span className="flex items-center gap-1.5">
						<span className={cn('truncate text-base font-medium', raised && 'line-through')}>
							{entity.name}
						</span>
						{item.kind === 'poi' && item.poi.dangerous && (
							<AlertTriangle
								className="size-4 shrink-0 text-warning"
								aria-label={t('workspace.poi.dangerous')}
							/>
						)}
						{raised && <Tag>{t('workspace.zone.raised')}</Tag>}
						{item.kind === 'poi' && item.poi.temporary && <Tag>{t('workspace.poi.temporary')}</Tag>}
					</span>
					<span className="flex items-center gap-1 text-sm text-muted-foreground">
						<span className="truncate">{typeName}</span>
						{item.distanceMeters != null && (
							<DistanceText className="shrink-0" prefix="· " meters={item.distanceMeters} />
						)}
					</span>
				</span>
			</button>
			{open && !gestures.isReadOnlyViewer && <RowActions item={item} gestures={gestures} />}
		</div>
	)
}

function RowActions({ item, gestures }: { item: PoiPanelItem; gestures: Gestures }) {
	const { t } = useTranslation()
	const action = (icon: ReactNode, label: string, run: () => void, destructive = false) => (
		<Button
			key={label}
			variant="outline"
			disabled={!gestures.canManage}
			onClick={run}
			className={cn('h-11 text-base', destructive && 'text-destructive')}
		>
			{icon}
			{label}
		</Button>
	)
	const entries =
		item.kind === 'poi'
			? [
					action(<Pencil />, t('common.edit'), () => gestures.onEditPoi(item.poi)),
					action(<Navigation />, t('workspace.poi.assignAsset'), () =>
						gestures.onAssignPoi(item.poi),
					),
					action(
						<AlertTriangle />,
						item.poi.dangerous ? t('workspace.poi.markSafe') : t('workspace.poi.markDangerous'),
						() => gestures.toggleDangerous(item.poi),
					),
					action(<Trash2 />, t('common.delete'), () => gestures.onDeletePoi(item.poi), true),
				]
			: [
					action(<Pencil />, t('common.edit'), () => gestures.onEditZone(item.zone)),
					action(
						<Flag />,
						item.zone.status === 'levé'
							? t('workspace.zone.reactivate')
							: t('workspace.zone.raise'),
						() => gestures.toggleRaised(item.zone),
					),
					action(<Trash2 />, t('common.delete'), () => gestures.onDeleteZone(item.zone), true),
				]
	return <div className="flex flex-wrap gap-2 px-4 pb-3">{entries}</div>
}

function Tag({ children }: { children: ReactNode }) {
	return (
		<span className="shrink-0 rounded bg-background px-1.5 py-0.5 text-xs text-muted-foreground">
			{children}
		</span>
	)
}

export function PoiTile({ poiType, size = 'size-10' }: { poiType?: PoiTypeRow; size?: string }) {
	// A Type from a newer deployed version can carry an icon key this build doesn't know.
	const Icon = (poiType && ICON_COMPONENTS[poiType.icon]) ?? ICON_COMPONENTS.MapPin
	return (
		<span
			aria-hidden
			className={cn('flex shrink-0 items-center justify-center rounded-lg', size)}
			style={{ backgroundColor: poiType?.color ?? 'var(--muted-foreground)' }}
		>
			<Icon className="size-5 text-white" />
		</span>
	)
}

export function ZoneTile({
	zoneType,
	size = 'size-10',
}: { zoneType?: ZoneTypeRow; size?: string }) {
	return (
		<span aria-hidden className={cn('flex shrink-0 items-center justify-center', size)}>
			<span
				className="size-7 rounded-md"
				style={{
					backgroundColor: zoneType?.fillColor ?? 'transparent',
					border: `2px ${zoneType?.strokeStyle === 'dashed' ? 'dashed' : 'solid'} ${zoneType?.strokeColor ?? 'var(--muted-foreground)'}`,
				}}
			/>
		</span>
	)
}
