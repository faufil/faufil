import { Search } from 'lucide-react'
import type { Dispatch, SetStateAction } from 'react'
import { useTranslation } from 'react-i18next'

import type { PoiTypeRow, ZoneTypeRow } from '@/components/type-dialogs'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { cn } from '@/lib/utils'

import type { MapBounds, PoiPanelFilterState, PoiPanelSegment } from './poi-panel-filter'
import type { PoiPanelData } from './use-poi-panel-data'

type SetFilter = Dispatch<SetStateAction<PoiPanelFilterState>>

export const SEGMENTS: PoiPanelSegment[] = ['all', 'points', 'zones']

// The POI tab's filters, shared by the desktop panel and the phone's « Filtres ».
export function PoiPanelSearch({
	filter,
	setFilter,
	poiTypes,
	zoneTypes,
}: {
	filter: PoiPanelFilterState
	setFilter: SetFilter
	poiTypes: PoiTypeRow[]
	zoneTypes: ZoneTypeRow[]
}) {
	const { t } = useTranslation()
	return (
		<>
			<div className="relative">
				<Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
				<Input
					value={filter.query}
					onChange={(event) => setFilter((f) => ({ ...f, query: event.target.value }))}
					placeholder={t('workspace.poi.searchPlaceholder')}
					aria-label={t('workspace.poi.searchPlaceholder')}
					className="pl-8 text-sm"
				/>
			</div>

			<Select
				value={filter.typeId ?? ''}
				onChange={(event) => setFilter((f) => ({ ...f, typeId: event.target.value || null }))}
				aria-label={t('workspace.poi.allTypes')}
			>
				<option value="">{t('workspace.poi.allTypes')}</option>
				{poiTypes.map((poiType) => (
					<option key={poiType.id} value={poiType.id}>
						{poiType.name}
					</option>
				))}
				{zoneTypes.map((zoneType) => (
					<option key={zoneType.id} value={zoneType.id}>
						{zoneType.name}
					</option>
				))}
			</Select>
		</>
	)
}

export function PoiPanelChecks({
	filter,
	setFilter,
	mapBounds,
}: {
	filter: PoiPanelFilterState
	setFilter: SetFilter
	mapBounds: MapBounds | null
}) {
	const { t } = useTranslation()
	return (
		<div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
			<label className="flex items-center gap-1.5">
				<input
					type="checkbox"
					checked={filter.dangerousOnly}
					onChange={(event) => setFilter((f) => ({ ...f, dangerousOnly: event.target.checked }))}
				/>
				{t('workspace.poi.dangerous')}
			</label>
			<label className="flex items-center gap-1.5">
				<input
					type="checkbox"
					checked={filter.showRaisedZones}
					onChange={(event) => setFilter((f) => ({ ...f, showRaisedZones: event.target.checked }))}
				/>
				{t('workspace.zone.showRaised')}
			</label>
			<label className={cn('flex items-center gap-1.5', mapBounds === null && 'opacity-50')}>
				<input
					type="checkbox"
					checked={filter.limitToView}
					disabled={mapBounds === null}
					onChange={(event) => setFilter((f) => ({ ...f, limitToView: event.target.checked }))}
				/>
				{t('workspace.poi.limitToView')}
			</label>
		</div>
	)
}

export function PoiPanelCount({ data }: { data: PoiPanelData }) {
	const { t } = useTranslation()
	const { result, filterActive } = data
	return (
		<div className="flex items-center justify-between text-xs text-muted-foreground">
			<span>
				{filterActive
					? t('workspace.poi.countFiltered', {
							count: result.matchedCount,
							total: result.totalCount,
						})
					: t('workspace.poi.countAll', { count: result.totalCount })}
			</span>
			{filterActive && (
				<button type="button" className="hover:underline" onClick={data.resetFilter}>
					{t('workspace.journal.filter.reset')}
				</button>
			)}
		</div>
	)
}
