import { Eye, EyeOff, FilterX } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { QueryState } from '@/components/query-state'
import { Button } from '@/components/ui/button'

import type { PoiPanelItem, filterPoiPanel } from './poi-panel-filter'
import { GroupHeader } from './poi-panel-rows'

// The scrollable body of the POI tab: error, empty states, then the items (flat,
// or split "in view" / "elsewhere" once the map bounds filter applies).
export function PoiPanelList({
	isError,
	result,
	onRetry,
	onResetFilter,
	renderItem,
	importBatchesSection,
}: {
	isError: boolean
	result: ReturnType<typeof filterPoiPanel>
	onRetry: () => void
	onResetFilter: () => void
	renderItem: (item: PoiPanelItem) => ReactNode
	importBatchesSection?: ReactNode
}) {
	const { t } = useTranslation()
	return (
		<div className="flex-1 overflow-y-auto p-3">
			{isError ? (
				<QueryState isError onRetry={onRetry} errorLabel={t('workspace.poi.loadError')} />
			) : result.totalCount === 0 ? (
				<p className="text-sm text-muted-foreground">{t('workspace.poi.emptyOperation')}</p>
			) : result.matchedCount === 0 ? (
				<div className="flex h-full flex-col items-center justify-center gap-2 text-center">
					<FilterX className="size-6 text-muted-foreground" />
					<p className="text-sm text-muted-foreground">{t('workspace.poi.emptyFiltered')}</p>
					<Button variant="outline" size="sm" onClick={onResetFilter}>
						{t('workspace.journal.filter.reset')}
					</Button>
				</div>
			) : result.groups === null ? (
				<div className="flex flex-col gap-1">{result.items.map(renderItem)}</div>
			) : (
				<div className="flex flex-col gap-3">
					{result.groups.inView.length > 0 && (
						<div className="flex flex-col gap-1">
							<GroupHeader
								icon={Eye}
								label={t('workspace.poi.inViewGroup')}
								count={result.groups.inView.length}
							/>
							{result.groups.inView.map(renderItem)}
						</div>
					)}
					{result.groups.elsewhere.length > 0 && (
						<div className="flex flex-col gap-1">
							<GroupHeader
								icon={EyeOff}
								label={t('workspace.poi.elsewhereGroup')}
								count={result.groups.elsewhere.length}
							/>
							{result.groups.elsewhere.map(renderItem)}
						</div>
					)}
				</div>
			)}
			{importBatchesSection && <div className="mt-4">{importBatchesSection}</div>}
		</div>
	)
}
