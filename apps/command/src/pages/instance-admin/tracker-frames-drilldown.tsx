// The raw frames of one Tracker, now the « Données brutes » part folded at the bottom
// of a replay: the per-frame capturedAt/receivedAt gap and lag, and the uploaded
// diagnostic log, on the replay's interval. Reads `instanceAdmin.listTrackerFrames`
// (audited server-side on the first page). The interval picker, the map and the device
// strip moved to the replay itself.

import { useInfiniteQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import {
	debugLogStateMessageKey,
	describeDebugLogState,
	describeUploadContext,
	previewLog,
} from '@/lib/tracker-debug-log'
import {
	type SupervisionLevel,
	accuracyLevel,
	formatFrameTimestamp,
	framesToCopyText,
	latencyLevel,
	uploadsToCopyText,
} from '@/lib/tracker-frames-format'
import { useTRPC } from '@/lib/trpc'
import { INSTANTANEOUS_FRAME_MAX_LAG_SECONDS } from '@faufil/domain'
import { formatAge } from '@faufil/i18n'

export interface SupervisionInterval {
	from: Date
	to: Date
}

export type DrilldownTracker = {
	operationId: string
	assetId: string
	userId: string | null
}

function formatCoord(value: number): string {
	return value.toFixed(5)
}

// latency/accuracy colour cue: the anomaly must be visible.
const LEVEL_CLASS: Record<SupervisionLevel, string> = {
	normal: '',
	warning: 'text-warning',
	critical: 'text-destructive',
}

// One interval, held by the page, drives the frames table and the uploaded log.
export function TrackerFramesDrilldown({
	tracker,
	interval,
}: {
	tracker: DrilldownTracker
	interval: SupervisionInterval
}) {
	const { t, i18n } = useTranslation()
	const trpc = useTRPC()
	// An inverted interval sends nothing. The server refuses it too, but a
	// round-trip to learn what the form could say immediately is a worse experience and a
	// wasted read of `positions`.
	const intervalIsValid = interval.to.getTime() > interval.from.getTime()
	// Local to the panel, unlike the interval: the interval is held by the parent
	// because it is meant to drive other surfaces, this flag is not. Toggling it restarts
	// the infinite query from its first page (the flag is part of the key), so the audit
	// records the consultation again — which is right, since it shows something different.
	const [instantaneousOnly, setInstantaneousOnly] = useState(false)

	const query = useInfiniteQuery(
		trpc.instanceAdmin.listTrackerFrames.infiniteQueryOptions(
			{
				operationId: tracker.operationId,
				assetId: tracker.assetId,
				userId: tracker.userId,
				from: interval.from,
				to: interval.to,
				instantaneousOnly,
				limit: 50,
			},
			{
				getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
				enabled: intervalIsValid,
			},
		),
	)
	const rows = query.data?.pages.flatMap((page) => page.rows) ?? []
	const none = t('instanceAdmin.supervision.drilldown.none')

	// The uploaded diagnostic log, on the *same window* as the frames above, so a
	// gap in the frames can be read against what the phone was saying during it. Paged
	// rather than loaded whole: an upload can be long and several accumulate. The server
	// audits the consultation on the first (cursor-less) page only.
	const debugLogQuery = useInfiniteQuery(
		trpc.deviceDebugLog.listForTracker.infiniteQueryOptions(
			{ userId: tracker.userId, from: interval.from, to: interval.to, limit: 5 },
			{
				getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
				enabled: intervalIsValid,
			},
		),
	)
	const debugLogUploads = debugLogQuery.data?.pages.flatMap((page) => page.rows)
	const debugLogState = describeDebugLogState({
		hasUserId: tracker.userId !== null,
		isLoading: debugLogQuery.isLoading,
		uploads: debugLogUploads,
		hasAnyEver: debugLogQuery.data?.pages[0]?.hasAnyEver,
	})
	// Which uploads the operator has chosen to see in full.
	const [expandedUploads, setExpandedUploads] = useState<Set<string>>(new Set())
	return (
		<section className="flex flex-col gap-2">
			{/* How late a frame arrived, an axis of its own next to the interval. */}
			<label
				htmlFor="drilldown-instantaneous"
				className="flex items-center gap-2 self-start text-muted-foreground text-sm"
				title={t('instanceAdmin.supervision.drilldown.instantaneousHint', {
					seconds: INSTANTANEOUS_FRAME_MAX_LAG_SECONDS,
				})}
			>
				<Switch
					id="drilldown-instantaneous"
					checked={instantaneousOnly}
					onCheckedChange={setInstantaneousOnly}
				/>
				{t('instanceAdmin.supervision.drilldown.instantaneousOnly')}
			</label>

			{!intervalIsValid && (
				<p className="text-destructive text-sm" data-testid="interval-invalid">
					{t('instanceAdmin.supervision.drilldown.invalidInterval')}
				</p>
			)}

			{query.isLoading ? (
				<p className="text-sm text-muted-foreground">
					{t('instanceAdmin.supervision.drilldown.loading')}
				</p>
			) : rows.length === 0 ? (
				<p className="text-muted-foreground text-sm">
					{/* "no instantaneous frame" is not "no frame": the first means the
					    device only ever transmitted late, which is a diagnosis in itself
					    rather than an absence. */}
					{t(
						instantaneousOnly
							? 'instanceAdmin.supervision.drilldown.emptyInstantaneous'
							: 'instanceAdmin.supervision.drilldown.empty',
						{ seconds: INSTANTANEOUS_FRAME_MAX_LAG_SECONDS },
					)}
				</p>
			) : (
				<div className="flex flex-col gap-3">
					{/* Copy the loaded frames as pasteable text, one line per frame. */}
					<div className="flex justify-end">
						<Button
							variant="outline"
							size="sm"
							onClick={() => {
								void navigator.clipboard.writeText(framesToCopyText(rows, i18n.language))
							}}
						>
							{t('instanceAdmin.supervision.drilldown.copyPositions')}
						</Button>
					</div>
					{/* Cap the table's height and give it its own scroll so "Charger
					    plus" (and the debug-log section below) stay put no matter how many
					    pages are loaded, instead of the table growing the whole panel. */}
					<div className="max-h-[420px] overflow-auto">
						<div className="grid min-w-[820px] grid-cols-[1fr_1fr_auto_1fr_auto_auto_auto_auto] gap-x-4 gap-y-1 text-sm">
							{(
								[
									'captured',
									'received',
									'lag',
									'position',
									'accuracy',
									'heading',
									'speed',
									'battery',
								] as const
							).map((col) => (
								<div
									key={col}
									// Header stays visible while the body scrolls under it; an opaque
									// bg so rows don't show through the sticky header.
									className="sticky top-0 z-10 bg-background pb-1 font-medium text-muted-foreground"
								>
									{t(`instanceAdmin.supervision.drilldown.columns.${col}`)}
								</div>
							))}
							{rows.map((row) => (
								<div key={row.id} className="contents">
									<div className="whitespace-nowrap">
										{formatFrameTimestamp(row.capturedAt, i18n.language)}
									</div>
									{/* "Reçu" tinted by latency: orange > 30s, red > 2 min. */}
									<div className={`whitespace-nowrap ${LEVEL_CLASS[latencyLevel(row.lagSeconds)]}`}>
										{formatFrameTimestamp(row.receivedAt, i18n.language)}
									</div>
									<div className="whitespace-nowrap tabular-nums text-muted-foreground">
										{/* Same escalating format (13 s / 2 min / 1 h) as the
										    "received" column, not a raw "3600 s". */}
										{formatAge(t, row.lagSeconds)}
									</div>
									<div className="whitespace-nowrap tabular-nums">
										{formatCoord(row.lat)}, {formatCoord(row.lon)}
									</div>
									{/* Accuracy tinted: orange > 10 m, red > 20 m. */}
									<div
										className={`whitespace-nowrap tabular-nums ${LEVEL_CLASS[accuracyLevel(row.accuracy)]}`}
									>
										{Math.round(row.accuracy)} m
									</div>
									<div className="whitespace-nowrap tabular-nums text-muted-foreground">
										{row.heading != null ? `${Math.round(row.heading)}°` : none}
									</div>
									<div className="whitespace-nowrap tabular-nums text-muted-foreground">
										{row.speed != null ? `${row.speed.toFixed(1)} m/s` : none}
									</div>
									<div className="whitespace-nowrap tabular-nums text-muted-foreground">
										{row.batteryLevel != null ? `${row.batteryLevel}%` : none}
									</div>
								</div>
							))}
						</div>
					</div>
				</div>
			)}

			{query.hasNextPage && (
				<Button
					variant="outline"
					size="sm"
					className="self-center"
					disabled={query.isFetchingNextPage}
					onClick={() => query.fetchNextPage()}
				>
					{query.isFetchingNextPage
						? t('instanceAdmin.supervision.drilldown.loading')
						: t('instanceAdmin.supervision.drilldown.loadMore')}
				</Button>
			)}

			{/* The uploaded log, right under the frames rather than on a screen of its
			    own: an operator who sees a gap in the frames has to be able to read what the
			    phone said during that gap without hand-matching a person and a time range. */}
			<div className="flex flex-col gap-2 rounded-md border p-3">
				<div className="flex items-center justify-between gap-2">
					<h4 className="font-medium text-sm">{t('instanceAdmin.supervision.debugLog.title')}</h4>
					{/* Copy the currently-visible upload blocks as pasteable text. */}
					{debugLogState.kind === 'uploads' && (
						<Button
							variant="outline"
							size="sm"
							onClick={() => {
								void navigator.clipboard.writeText(
									uploadsToCopyText(debugLogState.uploads, i18n.language),
								)
							}}
						>
							{t('instanceAdmin.supervision.debugLog.copyLogs')}
						</Button>
					)}
				</div>
				{debugLogState.kind !== 'uploads' ? (
					<p className="text-muted-foreground text-sm">
						{t(debugLogStateMessageKey(debugLogState))}
					</p>
				) : (
					<div className="flex flex-col gap-3">
						{debugLogState.uploads.map((upload) => {
							const expanded = expandedUploads.has(upload.id)
							const preview = previewLog(upload.log, expanded)
							return (
								<div key={upload.id} className="flex flex-col gap-1">
									<div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-muted-foreground text-xs">
										<span>{formatFrameTimestamp(upload.createdAt, i18n.language)}</span>
										{/* May legitimately differ from the device band above, which
										    shows what the phone runs *now*. */}
										<span>{describeUploadContext(upload)}</span>
										<span>
											{t('instanceAdmin.supervision.debugLog.sequence', {
												from: upload.fromSeq,
												to: upload.toSeq,
											})}
										</span>
									</div>
									{preview.hiddenLineCount > 0 && (
										<button
											type="button"
											onClick={() =>
												setExpandedUploads((current) => new Set(current).add(upload.id))
											}
											className="self-start text-xs underline underline-offset-2 hover:no-underline"
										>
											{t('instanceAdmin.supervision.debugLog.showAll', {
												count: preview.hiddenLineCount,
											})}
										</button>
									)}
									<pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all rounded bg-muted p-2 text-xs">
										{preview.lines.join('\n')}
									</pre>
								</div>
							)
						})}
						{debugLogQuery.hasNextPage && (
							<Button
								variant="outline"
								size="sm"
								className="self-start"
								disabled={debugLogQuery.isFetchingNextPage}
								onClick={() => debugLogQuery.fetchNextPage()}
							>
								{t('instanceAdmin.supervision.drilldown.loadMore')}
							</Button>
						)}
					</div>
				)}
			</div>
		</section>
	)
}
