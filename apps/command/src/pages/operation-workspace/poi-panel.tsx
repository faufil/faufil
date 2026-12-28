import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
	CreatePoiTypeDialog,
	CreateZoneTypeDialog,
	type PoiTypeRow,
	type ZoneTypeRow,
} from '@/components/type-dialogs'
import { cn } from '@/lib/utils'

import type { PoiRow } from './dialogs'
import { PhonePoiPanel } from './phone/phone-poi-panel'
import { usePhoneMap } from './phone/use-phone-map'
import type { MapBounds, PoiPanelItem } from './poi-panel-filter'
import { PoiPanelChecks, PoiPanelCount, PoiPanelSearch, SEGMENTS } from './poi-panel-filters'
import { PoiPanelList } from './poi-panel-list'
import { PoiItemRow, ZoneItemRow } from './poi-panel-rows'
import { PoiPanelTools } from './poi-panel-tools'
import { usePoiPanelData } from './use-poi-panel-data'
import type { ZoneRow } from './zone-dialogs'

export interface PoiPanelProps {
	operationId: string
	poiTypes: PoiTypeRow[]
	zoneTypes: ZoneTypeRow[]
	// The map's current viewport center (view-center.ts: its live camera, else
	// the URL's `lat`/`lon`) — undefined only before the map has ever
	// reported a position (fresh page load, no saved viewport in the URL
	// yet), in which case "Point" falls back to DEFAULT_MAP_CENTER, same as
	// OperationMap's own initial-center fallback.
	viewportCenter: { lat: number; lon: number } | undefined
	// The map's own published bounds (workspace-context.tsx),
	// null until OperationMap has reported at least once.
	mapBounds: MapBounds | null
	canManage: boolean
	// An Observateur sees no write affordance in
	// this panel, unlike `canManage`-false MEMBER/ACTEUR who keep theirs
	// (disabled where refused, never hidden).
	isReadOnlyViewer: boolean
	drawModeActive: boolean
	onStartZoneDraw: (zoneTypeId: string) => void
	onCancelZoneDraw: () => void
	onDeletePoi: (poi: PoiRow) => void
	onAssignPoi: (poi: PoiRow) => void
	onEditPoi: (poi: PoiRow) => void
	onDeleteZone: (zone: ZoneRow) => void
	onEditZone: (zone: ZoneRow) => void
	onLocate: (kind: 'poi' | 'zone', id: string) => void
	// The Lots importés, at the bottom of the list (absent in the public space).
	importBatchesSection?: React.ReactNode
}

export function PoiPanel(props: PoiPanelProps) {
	const data = usePoiPanelData(props)
	// Its own panel on a phone, a public link's included.
	if (usePhoneMap()) return <PhonePoiPanel {...props} data={data} />
	return <DesktopPoiPanel {...props} data={data} />
}

function DesktopPoiPanel({
	operationId,
	poiTypes,
	zoneTypes,
	mapBounds,
	canManage,
	isReadOnlyViewer,
	drawModeActive,
	onStartZoneDraw,
	onCancelZoneDraw,
	onDeletePoi,
	onAssignPoi,
	onEditPoi,
	onDeleteZone,
	onEditZone,
	onLocate,
	importBatchesSection,
	data,
}: PoiPanelProps & { data: ReturnType<typeof usePoiPanelData> }) {
	const { t } = useTranslation()
	const [creatingPoiType, setCreatingPoiType] = useState(false)
	const [creatingZoneType, setCreatingZoneType] = useState(false)
	const { filter, setFilter, result } = data
	const poiTypeById = new Map(poiTypes.map((poiType) => [poiType.id, poiType]))
	const zoneTypeById = new Map(zoneTypes.map((zoneType) => [zoneType.id, zoneType]))
	const placePoint = (poiTypeId: string) => data.placePoint(poiTypeId)

	function renderItem(item: PoiPanelItem) {
		const shared = { canManage, isReadOnlyViewer, onLocate }
		if (item.kind === 'poi') {
			const poi = item.poi
			return (
				<PoiItemRow
					key={`poi-${poi.id}`}
					{...shared}
					item={item}
					poi={poi}
					poiType={poiTypeById.get(poi.poiTypeId)}
					onEditPoi={onEditPoi}
					onAssignPoi={onAssignPoi}
					onDeletePoi={onDeletePoi}
					onToggleDangerous={data.toggleDangerous}
				/>
			)
		}
		const zone = item.zone
		return (
			<ZoneItemRow
				key={`zone-${zone.id}`}
				{...shared}
				item={item}
				zone={zone}
				zoneType={zoneTypeById.get(zone.zoneTypeId)}
				onEditZone={onEditZone}
				onDeleteZone={onDeleteZone}
				onToggleRaised={data.toggleRaised}
			/>
		)
	}

	return (
		<div className="flex h-full flex-col">
			<div className="border-b px-3 py-2">
				<h3 className="text-sm font-semibold">{t('workspace.tabs.poi')}</h3>
			</div>
			<div className="flex flex-col gap-2 border-b p-3">
				<PoiPanelTools
					poiTypes={poiTypes}
					zoneTypes={zoneTypes}
					canManage={canManage}
					isReadOnlyViewer={isReadOnlyViewer}
					drawModeActive={drawModeActive}
					onPlacePoint={placePoint}
					onStartZoneDraw={onStartZoneDraw}
					onCancelZoneDraw={onCancelZoneDraw}
					onCreatePoiType={() => setCreatingPoiType(true)}
					onCreateZoneType={() => setCreatingZoneType(true)}
				/>

				<PoiPanelSearch {...{ filter, setFilter, poiTypes, zoneTypes }} />

				<div className="grid grid-cols-3 gap-1 rounded-lg border p-0.5">
					{SEGMENTS.map((segment) => (
						<button
							key={segment}
							type="button"
							onClick={() => setFilter((f) => ({ ...f, segment }))}
							className={cn(
								'rounded-md px-2 py-1 text-xs font-medium transition-colors',
								filter.segment === segment
									? 'bg-primary text-primary-foreground'
									: 'text-muted-foreground hover:bg-muted',
							)}
						>
							{t(`workspace.poi.segments.${segment}`)}
						</button>
					))}
				</div>

				<PoiPanelChecks {...{ filter, setFilter, mapBounds }} />
				<PoiPanelCount data={data} />
			</div>

			<PoiPanelList
				isError={data.isError}
				result={result}
				onRetry={data.retry}
				onResetFilter={data.resetFilter}
				renderItem={renderItem}
				importBatchesSection={importBatchesSection}
			/>

			<CreatePoiTypeDialog
				operationId={operationId}
				existingCount={poiTypes.length}
				disabled={!canManage}
				open={creatingPoiType}
				onOpenChange={setCreatingPoiType}
				onCreated={(created) => placePoint(created.id)}
			/>
			<CreateZoneTypeDialog
				operationId={operationId}
				disabled={!canManage}
				open={creatingZoneType}
				onOpenChange={setCreatingZoneType}
				onCreated={(created) => onStartZoneDraw(created.id)}
			/>
		</div>
	)
}
