import { MapPin, Plus, Spline, Square } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ICON_COMPONENTS } from '@/components/icon-picker'
import type { PoiTypeRow, ZoneTypeRow } from '@/components/type-dialogs'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

// The POI tab's "Outils": place a Point, draw a Zone (a Line is not there yet).
export function PoiPanelTools({
	poiTypes,
	zoneTypes,
	canManage,
	isReadOnlyViewer,
	drawModeActive,
	onPlacePoint,
	onStartZoneDraw,
	onCancelZoneDraw,
	onCreatePoiType,
	onCreateZoneType,
}: {
	poiTypes: PoiTypeRow[]
	zoneTypes: ZoneTypeRow[]
	canManage: boolean
	isReadOnlyViewer: boolean
	drawModeActive: boolean
	onPlacePoint: (poiTypeId: string) => void
	onStartZoneDraw: (zoneTypeId: string) => void
	onCancelZoneDraw: () => void
	onCreatePoiType: () => void
	onCreateZoneType: () => void
}) {
	const { t } = useTranslation()
	return (
		<div>
			<h4 className="mb-1.5 text-xs font-medium text-muted-foreground uppercase">
				{t('workspace.poi.tools')}
			</h4>
			<div className="grid grid-cols-3 gap-1.5">
				{!isReadOnlyViewer && (
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<button
								type="button"
								disabled={!canManage}
								className="flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-sm hover:bg-muted disabled:opacity-60"
							>
								<MapPin className="size-4" />
								{t('workspace.poi.point')}
							</button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="start">
							{poiTypes.map((poiType) => {
								// A Type created on a newer deployed version (rolling deploy) can carry
								// an icon key this build's ICON_NAMES doesn't know — fall back rather
								// than render `undefined`.
								const Icon = ICON_COMPONENTS[poiType.icon] ?? ICON_COMPONENTS.MapPin
								return (
									<DropdownMenuItem key={poiType.id} onSelect={() => onPlacePoint(poiType.id)}>
										<span
											className="flex size-4 shrink-0 items-center justify-center rounded-sm"
											style={{ backgroundColor: poiType.color }}
										>
											<Icon className="size-2.5 text-white" />
										</span>
										{poiType.name}
									</DropdownMenuItem>
								)
							})}
							{canManage && (
								<>
									{poiTypes.length > 0 && <DropdownMenuSeparator />}
									<DropdownMenuItem onSelect={() => onCreatePoiType()}>
										<Plus />
										{t('workspace.poi.newPoiType')}
									</DropdownMenuItem>
								</>
							)}
						</DropdownMenuContent>
					</DropdownMenu>
				)}
				<button
					type="button"
					disabled
					title={t('workspace.comingSoon')}
					className="flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-sm text-muted-foreground opacity-60"
				>
					<Spline className="size-4" />
					{t('workspace.poi.line')}
				</button>
				{isReadOnlyViewer ? null : drawModeActive ? (
					<button
						type="button"
						onClick={onCancelZoneDraw}
						className="flex items-center justify-center gap-1.5 rounded-lg border border-primary bg-primary/10 px-2 py-1.5 text-sm text-primary"
					>
						<Square className="size-4" />
						{t('workspace.poi.zone')}
					</button>
				) : (
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<button
								type="button"
								disabled={!canManage}
								className="flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-sm hover:bg-muted disabled:opacity-60"
							>
								<Square className="size-4" />
								{t('workspace.poi.zone')}
							</button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="start">
							<DropdownMenuLabel>{t('workspace.zone.typeToDrawTitle')}</DropdownMenuLabel>
							<DropdownMenuSeparator />
							{zoneTypes.map((zoneType) => (
								<DropdownMenuItem key={zoneType.id} onSelect={() => onStartZoneDraw(zoneType.id)}>
									<span
										className="size-3 shrink-0 rounded-sm"
										style={{
											backgroundColor: zoneType.fillColor ?? 'transparent',
											border: `1px ${zoneType.strokeStyle === 'dashed' ? 'dashed' : 'solid'} ${zoneType.strokeColor}`,
										}}
									/>
									{zoneType.name}
								</DropdownMenuItem>
							))}
							{canManage && (
								<>
									{zoneTypes.length > 0 && <DropdownMenuSeparator />}
									<DropdownMenuItem onSelect={() => onCreateZoneType()}>
										<Plus />
										{t('workspace.zone.newZoneType')}
									</DropdownMenuItem>
								</>
							)}
						</DropdownMenuContent>
					</DropdownMenu>
				)}
			</div>
		</div>
	)
}
