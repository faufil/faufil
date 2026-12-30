import { AlertTriangle, Loader2, XIcon } from 'lucide-react'
import type { Dispatch, SetStateAction } from 'react'
import { useTranslation } from 'react-i18next'

import { acknowledgeRouteSuggestionNotice } from '@/lib/route-suggestion-notice'

import type { MeasureEntries } from './map-measure/measure-entries'
import type { AssetRow } from './operation-map-types'
import { SelectionBar } from './selection-bar'

// The map's small transient overlay notices: the debug-positions
// legend, the route-suggestion dismiss banner, the per-Assignment "computing" loader,
// and the multi-select bar. Four independent, purely presentational `{condition && ...}`
// blocks, grouped here because they're all absolute-positioned siblings with no state
// of their own beyond what the caller already tracks.
interface MapOverlayNoticesProps {
	debugPositionsAssetId: string | null
	debugPositionsLines: { userId: string; userName: string; color: string }[]
	routeSuggestionCount: number
	routeNoticeAcknowledged: boolean
	setRouteNoticeAcknowledged: Dispatch<SetStateAction<boolean>>
	computingAssignments: { id: string; assetId: string }[]
	assetById: Map<string, AssetRow>
	selectedAssetIds: Set<string>
	onClearSelection: () => void
	onSendToPoi?: ((assetIds: string[]) => void) | null
	measure?: MeasureEntries // « Mesurer » and « Zone d'accès » of the selection bar
}

export function MapOverlayNotices({
	debugPositionsAssetId,
	debugPositionsLines,
	routeSuggestionCount,
	routeNoticeAcknowledged,
	setRouteNoticeAcknowledged,
	computingAssignments,
	assetById,
	...selection
}: MapOverlayNoticesProps) {
	const { t } = useTranslation()
	return (
		<>
			{debugPositionsAssetId && debugPositionsLines.length >= 2 && (
				<div
					data-testid="debug-positions-legend"
					className="absolute top-20 left-4 z-40 flex flex-col gap-1 rounded-lg bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md ring-1 ring-foreground/10"
				>
					{debugPositionsLines.map((line) => (
						<div key={line.userId} className="flex items-center gap-2">
							<span
								className="size-2.5 shrink-0 rounded-full"
								style={{ backgroundColor: line.color }}
							/>
							<span>{line.userName}</span>
						</div>
					))}
				</div>
			)}

			{routeSuggestionCount > 0 && !routeNoticeAcknowledged && (
				<div
					data-testid="route-suggestion-notice"
					className="absolute top-4 left-4 z-40 flex max-w-xs items-start gap-2 rounded-lg bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md ring-1 ring-foreground/10"
				>
					<AlertTriangle className="size-3.5 shrink-0 text-warning" />
					<span>{t('workspace.poi.routeSuggestionNotice')}</span>
					<button
						type="button"
						data-testid="route-suggestion-notice-dismiss"
						aria-label={t('workspace.poi.dismissRouteSuggestionNotice')}
						className="-m-1 shrink-0 rounded p-1 hover:bg-accent"
						onClick={() => {
							acknowledgeRouteSuggestionNotice(window.localStorage)
							setRouteNoticeAcknowledged(true)
						}}
					>
						<XIcon className="size-3.5" />
					</button>
				</div>
			)}

			{computingAssignments.length > 0 && (
				// bottom-right (not bottom-center, which the selection bar
				// below already occupies): a discreet, per-Assignment loader for every route
				// currently `computing`, regardless of which of the several triggers
				// (POI edit, manual move, deviation, or the manual button) caused it.
				<div
					data-testid="route-computing-notice"
					className="absolute right-4 bottom-4 z-40 flex flex-col gap-1 rounded-lg bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md ring-1 ring-foreground/10"
				>
					{computingAssignments.map((assignment) => (
						<div key={assignment.id} className="flex items-center gap-2">
							<Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground" />
							<span>
								{assetById.get(assignment.assetId)?.name ?? assignment.assetId} —{' '}
								{t('workspace.poi.routeComputing')}
							</span>
						</div>
					))}
				</div>
			)}

			<SelectionBar {...selection} />
		</>
	)
}
