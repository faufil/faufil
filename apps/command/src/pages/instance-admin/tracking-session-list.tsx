// (mockup 2601-rejeu-suivi/02) — the Suivis of one person's phone, newest first,
// 30 days per page. No coordinates and nothing written to the Registre: the list says how
// the phone sent, never where the person was. A row opens its replay.
import { useQueries } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DataTable, type DataTableColumn } from '@/components/data-table'
import { QueryState } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import {
	SENDING_COLORS,
	bandSegments,
	formatReplayDuration,
	trackingSessionInterval,
} from '@/lib/phone-replay-view'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'

import type { ReplayPerson } from './phone-replay-person'

type Session = RouterOutputs['phoneReplay']['listTrackingSessions']['sessions'][number]
const key = 'instanceAdmin.replay.sessions'

// A Pause reads as nothing to explain: the band leaves it pale.
export const BAND_COLOR = { ...SENDING_COLORS, paused: 'var(--muted)' } as const
const LEGEND = ['live', 'late', 'none'] as const

export function SendingLegend() {
	const { t } = useTranslation()
	return (
		<ul className="flex flex-wrap items-center gap-4 text-sm">
			{LEGEND.map((kind) => (
				<li key={kind} className="flex items-center gap-1.5">
					<span
						className="size-3 shrink-0 rounded-[3px]"
						style={{ background: BAND_COLOR[kind] }}
					/>
					{t(`instanceAdmin.replay.band.${kind}`)}
				</li>
			))}
		</ul>
	)
}

function SendingBand({ session }: { session: Session }) {
	const { t } = useTranslation()
	const segments = bandSegments(session.bands, session.startedAt, session.endedAt)
	return (
		<div
			className="flex h-4 w-full min-w-48 gap-0.5"
			role="img"
			aria-label={t(`${key}.bandLabel`, { percent: Math.round(session.liveShare * 100) })}
		>
			{segments.length === 0 ? (
				<span className="h-full w-full rounded-sm" style={{ background: BAND_COLOR.live }} />
			) : (
				segments.map((segment, index) => (
					<span
						// biome-ignore lint/suspicious/noArrayIndexKey: bands never reorder
						key={index}
						className="h-full min-w-0.5 rounded-sm"
						style={{ width: `${segment.widthPercent}%`, background: BAND_COLOR[segment.kind] }}
					/>
				))
			)}
		</div>
	)
}

function useColumns(person: ReplayPerson): DataTableColumn<Session>[] {
	const { t, i18n } = useTranslation()
	const day = new Intl.DateTimeFormat(i18n.language, {
		weekday: 'short',
		day: 'numeric',
		month: 'short',
	})
	const time = new Intl.DateTimeFormat(i18n.language, { hour: '2-digit', minute: '2-digit' })
	const percent = new Intl.NumberFormat(i18n.language, { style: 'percent' })
	const decimal = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 })
	const unknown = t('instanceAdmin.replay.unknown')
	return [
		{
			key: 'session',
			header: t(`${key}.columns.session`),
			cell: (session) => {
				const started = new Date(session.startedAt)
				const seconds = (new Date(session.endedAt).getTime() - started.getTime()) / 1000
				return (
					<div className="flex flex-col whitespace-nowrap">
						<Link
							to="/instance-admin/field-supervision/$operationId/$assetId"
							params={{ operationId: person.operationId, assetId: person.assetId }}
							search={{ userId: person.userId ?? undefined, ...trackingSessionInterval(session) }}
							className="inline-block font-semibold text-foreground underline-offset-2 first-letter:uppercase hover:text-primary hover:underline"
						>
							{day.format(started)}
						</Link>
						<span className="text-xs text-muted-foreground">
							{t(`${key}.startAndLength`, {
								time: time.format(started),
								length: formatReplayDuration(t, seconds),
							})}
						</span>
					</div>
				)
			},
		},
		{
			key: 'band',
			header: t(`${key}.columns.band`),
			className: 'w-full',
			cell: (session) => <SendingBand session={session} />,
		},
		{
			key: 'live',
			header: t(`${key}.columns.live`),
			kind: 'number',
			cell: (session) => percent.format(session.liveShare),
		},
		{
			key: 'longestLag',
			header: t(`${key}.columns.longestLag`),
			kind: 'number',
			cell: (session) => formatReplayDuration(t, session.longestLagSeconds),
		},
		{
			key: 'silent',
			header: t(`${key}.columns.silent`),
			kind: 'number',
			cell: (session) => t(`${key}.minutes`, { count: Math.round(session.silentSeconds / 60) }),
		},
		{
			key: 'battery',
			header: t(`${key}.columns.battery`),
			kind: 'number',
			cell: (session) =>
				session.batteryLossPerHour === null
					? unknown
					: `${decimal.format(session.batteryLossPerHour)} %`,
		},
	]
}

export function TrackingSessionList({ person }: { person: ReplayPerson }) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const columns = useColumns(person)
	// One query per page of 30 days; `before` is the previous page's `nextBefore`.
	const [cursors, setCursors] = useState<(string | null)[]>([null])
	const pages = useQueries({
		queries: cursors.map((before) =>
			trpc.phoneReplay.listTrackingSessions.queryOptions({
				operationId: person.operationId,
				assetId: person.assetId,
				userId: person.userId,
				before,
			}),
		),
	})
	const first = pages[0]
	const last = pages[pages.length - 1]
	const sessions = pages.flatMap((page) => page.data?.sessions ?? [])
	const nextBefore = last?.data?.nextBefore ?? null

	return (
		<>
			<div className="flex flex-wrap items-baseline justify-between gap-3">
				<h3 className="flex items-baseline gap-2 text-lg font-semibold">
					{t(`${key}.title`)}
					<span className="text-sm font-normal tabular-nums text-muted-foreground">
						{sessions.length}
					</span>
				</h3>
				<SendingLegend />
			</div>
			{first?.isLoading || first?.isError ? (
				<QueryState
					isLoading={first.isLoading}
					isError={first.isError}
					onRetry={() => void first.refetch()}
					loadingLabel={t(`${key}.loading`)}
					errorLabel={t(`${key}.loadError`)}
				/>
			) : (
				<DataTable
					columns={columns}
					rows={sessions}
					rowKey={(session) => String(session.startedAt)}
					empty={t(`${key}.empty`)}
				/>
			)}
			{nextBefore && (
				<Button
					variant="outline"
					size="sm"
					className="self-center"
					disabled={last?.isFetching}
					onClick={() => setCursors((current) => [...current, nextBefore])}
				>
					{t(`${key}.loadOlder`)}
				</Button>
			)}
		</>
	)
}
