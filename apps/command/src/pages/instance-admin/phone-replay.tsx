// (mockup 2601-rejeu-suivi/01) — one Suivi replayed: summary tiles, the map, the
// episodes worth a look, the timeline, the battery by network, the raw frames. One `getReplay` per
// interval, audited by the server; nothing on this page reads it again.
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { QueryState } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { REPLAY_CSV_COLUMNS, replayCsv } from '@/lib/phone-replay-csv'
import {
	type MeasureTracks,
	batteryDrainByNetwork,
	measureTracks,
	withPhoneState,
} from '@/lib/phone-replay-measures'
import {
	type ReplayViewPoint,
	nearestPointIndex,
	toReplayViewPoints,
	trackDistanceMeters,
} from '@/lib/phone-replay-view'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'
import { downloadBlob } from '@/pages/operation-workspace/journal-export'

import { EpisodeList } from './phone-replay-episodes'
import { PhoneReplayMap } from './phone-replay-map'
import type { ReplayPerson } from './phone-replay-person'
import { BatteryByNetwork, SummaryTiles } from './phone-replay-summary'
import { PhoneReplayTimeline, useReplayCursor } from './phone-replay-timeline'
import { TrackerFramesDrilldown } from './tracker-frames-drilldown'

type Replay = RouterOutputs['phoneReplay']['getReplay']
type Translate = ReturnType<typeof useTranslation>['t']
const key = 'instanceAdmin.replay'

interface Props {
	person: ReplayPerson
	phoneTitle: string
	device: string | null
	interval: { from: Date; to: Date }
}

export function PhoneReplay({ person, phoneTitle, device, interval }: Props) {
	const { t, i18n } = useTranslation()
	const trpc = useTRPC()
	const query = useQuery(
		trpc.phoneReplay.getReplay.queryOptions(
			{
				operationId: person.operationId,
				assetId: person.assetId,
				userId: person.userId,
				...interval,
			},
			// Read once per opening (each read writes a Registre line): never again
			// while the page stays open, and again when it is opened anew.
			{ staleTime: Number.POSITIVE_INFINITY, gcTime: 0, refetchOnWindowFocus: false },
		),
	)
	const tracks = useMemo(() => measureTracks(query.data?.measures ?? []), [query.data])
	const points = useMemo(
		() => withPhoneState(toReplayViewPoints(query.data?.points ?? []), tracks),
		[query.data, tracks],
	)
	const day = new Intl.DateTimeFormat(i18n.language, {
		weekday: 'long',
		day: 'numeric',
		month: 'long',
	}).format(interval.from)

	return (
		<section className="flex flex-col gap-4">
			<nav aria-label={t(`${key}.breadcrumb`)} className="flex gap-2 text-sm">
				<Link
					to="/instance-admin/field-supervision"
					className="text-primary underline-offset-2 hover:underline"
				>
					{t('instanceAdmin.nav.field')}
				</Link>
				<span aria-hidden>/</span>
				<Link
					to="/instance-admin/field-supervision/$operationId/$assetId"
					params={{ operationId: person.operationId, assetId: person.assetId }}
					search={{ userId: person.userId ?? undefined }}
					className="text-primary underline-offset-2 hover:underline"
				>
					{phoneTitle}
				</Link>
			</nav>
			<header className="flex flex-wrap items-end justify-between gap-3">
				<div className="flex flex-col gap-1">
					<h1 className="font-heading text-2xl font-semibold">{t(`${key}.title`, { day })}</h1>
					<p className="text-sm text-muted-foreground">
						{[timesLine(t, i18n.language, points), device].filter(Boolean).join(' · ')}
					</p>
				</div>
				<Button
					variant="outline"
					disabled={points.length === 0}
					onClick={() => exportCsv(t, points, interval.from)}
				>
					{t(`${key}.export`)}
				</Button>
			</header>
			{query.isLoading || query.isError || !query.data?.summary ? (
				<QueryState
					isLoading={query.isLoading}
					isError={query.isError}
					onRetry={() => void query.refetch()}
					isEmpty
					loadingLabel={t(`${key}.loading`)}
					errorLabel={t(`${key}.loadError`)}
					emptyLabel={t(`${key}.empty`)}
				/>
			) : (
				<ReplayBody
					replay={query.data}
					summary={query.data.summary}
					points={points}
					tracks={tracks}
				/>
			)}
			<RawData person={person} interval={interval} />
		</section>
	)
}

function timesLine(
	t: Translate,
	language: string,
	points: readonly ReplayViewPoint[],
): string | null {
	const first = points[0]
	const last = points[points.length - 1]
	if (!first || !last) return null
	const time = new Intl.DateTimeFormat(language, { hour: '2-digit', minute: '2-digit' })
	const km = new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(
		trackDistanceMeters(points) / 1000,
	)
	return t(`${key}.times`, {
		from: time.format(first.capturedAt),
		to: time.format(last.capturedAt),
		km,
	})
}

function exportCsv(t: Translate, points: readonly ReplayViewPoint[], from: Date) {
	const headers = REPLAY_CSV_COLUMNS.map((column) => t(`${key}.csv.${column}`))
	const name = `suivi-${from.toISOString().slice(0, 10)}.csv`
	downloadBlob(name, new Blob([replayCsv(points, headers)], { type: 'text/csv;charset=utf-8' }))
}

function ReplayBody({
	replay,
	summary,
	points,
	tracks,
}: {
	replay: Replay
	summary: NonNullable<Replay['summary']>
	points: readonly ReplayViewPoint[]
	tracks: MeasureTracks
}) {
	const { t } = useTranslation()
	const cursor = useReplayCursor(points)
	// The map and the rows read the same instant, from the first point on.
	const cursorIndex = points.length === 0 ? null : nearestPointIndex(points, cursor.at)
	const bursts = useMemo(
		() =>
			replay.episodes.flatMap((episode) =>
				episode.kind === 'burst'
					? [{ receivedAt: new Date(episode.receivedAt).getTime(), count: episode.pointCount }]
					: [],
			),
		[replay.episodes],
	)
	const drains = useMemo(() => batteryDrainByNetwork(replay.measures), [replay.measures])
	return (
		<>
			<SummaryTiles
				summary={summary}
				episodes={replay.episodes}
				points={points}
				hasNetwork={tracks.network.length > 0}
			/>
			{replay.sampleEvery > 1 && (
				<p className="text-sm text-muted-foreground">
					{t(`${key}.sampled`, { every: replay.sampleEvery })}
				</p>
			)}
			<div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
				<PhoneReplayMap
					points={points}
					cursorIndex={cursorIndex}
					onPick={(index) => cursor.moveTo(points[index]?.capturedAt ?? cursor.at)}
				/>
				<EpisodeList
					episodes={replay.episodes}
					tracks={tracks}
					cursorAt={cursor.cursorAt}
					onSelect={(e) => cursor.focus(new Date(e.from).getTime(), new Date(e.to).getTime())}
				/>
			</div>
			<PhoneReplayTimeline
				points={points}
				outings={replay.soloOutings}
				bursts={bursts}
				tracks={tracks}
				cursor={cursor}
			/>
			<BatteryByNetwork drains={drains} />
		</>
	)
}

// The frames table and the diagnostic log, on the same interval. Nothing is read until the
// part is opened: the table is a second audited read the operator may not need.
function RawData({ person, interval }: Pick<Props, 'person' | 'interval'>) {
	const { t } = useTranslation()
	const [open, setOpen] = useState(false)
	return (
		<details
			className="rounded-xl border bg-card"
			onToggle={(event) => setOpen(event.currentTarget.open)}
		>
			<summary className="cursor-pointer px-4 py-3 font-semibold">{t(`${key}.rawData`)}</summary>
			{open && (
				<div className="border-t p-3">
					<TrackerFramesDrilldown
						tracker={{
							operationId: person.operationId,
							assetId: person.assetId,
							userId: person.userId,
						}}
						interval={interval}
					/>
				</div>
			)}
		</details>
	)
}
