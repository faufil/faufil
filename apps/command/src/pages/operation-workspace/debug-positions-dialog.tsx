// App PC debug view onto the raw `positions` table (one row per crew member's
// own GPS report feeding this Asset), distinct from the map's trail which only
// ever shows the smoothed/computed Asset Position (`assetPositionHistory`). Explicitly
// marked as a debug tool (warning Badge below), not part of the normal operator flow —
// same "not a polished operator feature" framing as App Terrain's own debug-only
// elements (AssetScreen.tsx's phone card, manual-placement styling).

import { useInfiniteQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useTRPC } from '@/lib/trpc'

import type { AssetRow } from './dialogs'

const formatCoord = (value: number) => value.toFixed(5)

// Each column fits a full value (5 decimals, an English date with seconds), uncut.
const POSITION_ROW_GRID =
	'grid min-w-[45.5rem] grid-cols-[minmax(6rem,1fr)_10rem_4.5rem_10.5rem_10.5rem] gap-3 px-2 whitespace-nowrap'

export function AssetDebugPositionsDialog({
	asset,
	operationId,
	onOpenChange,
}: {
	asset: AssetRow | null
	operationId: string
	onOpenChange: (open: boolean) => void
}) {
	const { t } = useTranslation()

	return (
		<Dialog open={!!asset} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-4xl">
				<DialogHeader>
					<DialogTitle>
						{t('workspace.equipes.debugPositions.title', { assetName: asset?.name ?? '' })}
					</DialogTitle>
				</DialogHeader>
				<Badge variant="warning" className="w-fit">
					{t('workspace.equipes.debugPositions.badge')}
				</Badge>
				{/* Keyed by assetId so switching the target Moyen (dialog stays mounted,
				    only `asset` changes) starts pagination fresh instead of carrying over
				    the previous Moyen's already-fetched pages. */}
				{asset && <RawPositionsList key={asset.id} assetId={asset.id} operationId={operationId} />}
			</DialogContent>
		</Dialog>
	)
}

function RawPositionsList({ assetId, operationId }: { assetId: string; operationId: string }) {
	const { t, i18n } = useTranslation()
	const trpc = useTRPC()
	const query = useInfiniteQuery(
		trpc.position.listRaw.infiniteQueryOptions(
			{ operationId, assetId, limit: 50 },
			{ getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined },
		),
	)
	const rows = query.data?.pages.flatMap((page) => page.rows) ?? []

	return (
		<div className="flex flex-col gap-2 overflow-x-auto">
			<div className={`${POSITION_ROW_GRID} text-xs font-medium text-muted-foreground`}>
				<span>{t('workspace.equipes.debugPositions.columnUser')}</span>
				<span>{t('workspace.equipes.debugPositions.columnPosition')}</span>
				<span>{t('workspace.equipes.debugPositions.columnAccuracy')}</span>
				<span>{t('workspace.equipes.debugPositions.columnCaptured')}</span>
				<span>{t('workspace.equipes.debugPositions.columnReceived')}</span>
			</div>
			<div className="flex max-h-96 min-w-[45.5rem] flex-col gap-0.5 overflow-y-auto">
				{rows.length === 0 && !query.isLoading && (
					<p className="px-2 py-1 text-sm text-muted-foreground">
						{t('workspace.equipes.debugPositions.empty')}
					</p>
				)}
				{rows.map((row) => (
					<div
						key={row.id}
						className={`${POSITION_ROW_GRID} rounded-md py-1 text-sm tabular-nums hover:bg-muted`}
					>
						<span className="truncate">{row.userName}</span>
						<span>{`${formatCoord(row.lat)}, ${formatCoord(row.lon)}`}</span>
						<span>{Math.round(row.accuracy)} m</span>
						<span>{new Date(row.capturedAt).toLocaleString(i18n.language)}</span>
						<span>{new Date(row.receivedAt).toLocaleString(i18n.language)}</span>
					</div>
				))}
			</div>
			{query.hasNextPage && (
				<Button
					variant="outline"
					size="sm"
					className="self-center"
					disabled={query.isFetchingNextPage}
					onClick={() => query.fetchNextPage()}
				>
					{query.isFetchingNextPage
						? t('workspace.equipes.debugPositions.loading')
						: t('workspace.equipes.debugPositions.loadMore')}
				</Button>
			)}
		</div>
	)
}
