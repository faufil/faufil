import { ListFilter, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { QueryState } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import type { PoiPanelProps } from '../poi-panel'
import { PoiPanelChecks, PoiPanelCount, PoiPanelSearch, SEGMENTS } from '../poi-panel-filters'
import type { PoiPanelData } from '../use-poi-panel-data'
import { useOptionalOperationWorkspace } from '../workspace-context'
import { PhonePoiAdd } from './phone-poi-add'
import { PhonePoiRow } from './phone-poi-row'

// The Points tab on a phone: its title and « Ajouter », Tout / Points / Zones,
// the search and the other filters behind a button, then one line per point or Zone. The Lots
// importés stay at the bottom of the list.
export function PhonePoiPanel(props: PoiPanelProps & { data: PoiPanelData }) {
	const { t } = useTranslation()
	const phoneSheet = useOptionalOperationWorkspace()?.phoneSheet // none on a public link
	const { data, poiTypes, zoneTypes, mapBounds } = props
	const { filter, setFilter, result } = data
	const [adding, setAdding] = useState(false)
	const [filtersOpen, setFiltersOpen] = useState(false)
	const [openKey, setOpenKey] = useState<string | null>(null)

	if (adding) return <PhonePoiAdd {...props} onClose={() => setAdding(false)} />

	const items = result.groups ? [...result.groups.inView, ...result.groups.elsewhere] : result.items
	const poiTypeById = new Map(poiTypes.map((poiType) => [poiType.id, poiType]))
	const zoneTypeById = new Map(zoneTypes.map((zoneType) => [zoneType.id, zoneType]))
	const chip = 'h-11 shrink-0 rounded-full border px-4 text-base'
	return (
		<div className="flex h-full flex-col">
			<div className="flex shrink-0 items-center gap-1 px-4 pb-2">
				<h3 className="mr-auto text-xl font-semibold">{t('workspace.tabs.poi')}</h3>
				<Button
					variant="ghost"
					size="icon"
					className={cn('size-11', filtersOpen && 'bg-accent')}
					aria-label={t('workspace.equipes.filters')}
					title={t('workspace.equipes.filters')}
					aria-pressed={filtersOpen}
					onClick={() => setFiltersOpen((open) => !open)}
				>
					<ListFilter />
				</Button>
				{!props.isReadOnlyViewer && (
					<Button
						className="h-11 px-4 text-base"
						disabled={!props.canManage}
						onClick={() => {
							phoneSheet?.setSheetHeight('medium') // the map shows above, the tiles below
							setAdding(true)
						}}
					>
						<Plus />
						{t('workspace.phone.poi.add')}
					</Button>
				)}
			</div>
			<div className="flex shrink-0 gap-2 overflow-x-auto px-4 pb-3">
				{SEGMENTS.map((segment) => (
					<button
						key={segment}
						type="button"
						aria-pressed={filter.segment === segment}
						onClick={() => setFilter((f) => ({ ...f, segment }))}
						className={cn(
							chip,
							filter.segment === segment
								? 'border-primary bg-primary text-primary-foreground'
								: 'bg-background',
						)}
					>
						{t(`workspace.poi.segments.${segment}`)}
					</button>
				))}
			</div>
			{(filtersOpen || data.filterActive) && (
				<div className="flex shrink-0 flex-col gap-2 px-4 pb-3">
					{filtersOpen && <PoiPanelSearch {...{ filter, setFilter, poiTypes, zoneTypes }} />}
					{filtersOpen && <PoiPanelChecks {...{ filter, setFilter, mapBounds }} />}
					<PoiPanelCount data={data} />
				</div>
			)}
			<div className="flex-1 overflow-y-auto border-t">
				{data.isError ? (
					<QueryState isError onRetry={data.retry} errorLabel={t('workspace.poi.loadError')} />
				) : items.length === 0 ? (
					<p className="p-4 text-muted-foreground">
						{t(
							result.totalCount === 0
								? 'workspace.poi.emptyOperation'
								: 'workspace.poi.emptyFiltered',
						)}
					</p>
				) : (
					items.map((item) => {
						const key = `${item.kind}-${item.kind === 'poi' ? item.poi.id : item.zone.id}`
						return (
							<PhonePoiRow
								key={key}
								item={item}
								poiType={item.kind === 'poi' ? poiTypeById.get(item.poi.poiTypeId) : undefined}
								zoneType={item.kind === 'zone' ? zoneTypeById.get(item.zone.zoneTypeId) : undefined}
								open={openKey === key}
								onToggle={() => setOpenKey((current) => (current === key ? null : key))}
								gestures={{ ...props, ...data }}
							/>
						)
					})
				)}
				{props.importBatchesSection && <div className="p-4">{props.importBatchesSection}</div>}
			</div>
		</div>
	)
}
