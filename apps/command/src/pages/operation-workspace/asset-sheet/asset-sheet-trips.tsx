import { formatDistanceMeters } from '@faufil/domain'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { formatClockTime } from '@/lib/operation-planned-end'
import { cn } from '@/lib/utils'

import { tripDurationLabel } from './asset-sheet-parts'
import {
	type NamedPlace,
	type TimelineEntry,
	type TripDay,
	type TripView,
	tripTimeline,
} from './asset-sheet-trip-view'
import type { AssetTripsDay } from './asset-sheet-trips-data'
import { TripReplayLink } from './sheet-section-action'

type Translate = (key: string, options?: Record<string, unknown>) => string

export interface AssetSheetTripsProps {
	days: AssetTripsDay[]
	empty: boolean
	now: Date
	canLoadDayBefore: boolean
	onLoadDayBefore: () => void
	openId: string | null
	openPath: [number, number][][]
	onChoose: (tripId: string) => void
	showAll: boolean
	onToggleShowAll: () => void
	places: ReadonlyArray<NamedPlace>
	// The Moyen's last reading, the end of a Trajet in progress.
	currentAt: Date | null
	// « Rejouer » links to this Operation's Rejeu at the Trajet's start; null without access.
	replayOperationId: string | null
}

// The « Trajets » tab (maquette 2203, captures 05 to 07, 16): the
// Trajets of each day, most recent first; the open one lists its departure, stops, gaps,
// arrival and the planned itinerary.
export function AssetSheetTrips(props: AssetSheetTripsProps) {
	const { t, i18n } = useTranslation()
	const label = (day: TripDay) => dayLabel(t, day, props.now, i18n.language)
	if (props.empty && !props.canLoadDayBefore) {
		return (
			<p className="px-4 py-6 text-sm text-muted-foreground">{t('workspace.assetSheet.noTrips')}</p>
		)
	}
	return (
		<div className="space-y-4 px-4 py-3">
			{props.days.map((entry, k) => (
				<section key={entry.day.since.toISOString()} aria-label={label(entry.day)}>
					<div className="mb-2 flex items-center justify-between gap-2">
						<h3 className="text-sm font-semibold">{label(entry.day)}</h3>
						{k === 0 && !props.empty && (
							<Button
								variant="link"
								size="xs"
								className="h-auto px-0"
								aria-pressed={props.showAll}
								onClick={props.onToggleShowAll}
							>
								{t('workspace.assetSheet.showAllTrips')}
							</Button>
						)}
					</div>
					{entry.trips.length === 0 && !entry.loading && (
						<p className="text-sm text-muted-foreground">{t('workspace.assetSheet.noTrips')}</p>
					)}
					<ul className="space-y-2">
						{entry.trips.map((trip) => (
							<TripCard key={trip.id} trip={trip} open={trip.id === props.openId} {...props} />
						))}
					</ul>
				</section>
			))}
			{props.canLoadDayBefore && (
				<Button variant="outline" size="sm" className="w-full" onClick={props.onLoadDayBefore}>
					{t('workspace.assetSheet.dayBefore')}
				</Button>
			)}
		</div>
	)
}

export function dayLabel(t: Translate, day: TripDay, now: Date, lang: string): string {
	if (day.until.getTime() > now.getTime() && day.since.getTime() <= now.getTime()) {
		return t('workspace.assetSheet.today')
	}
	return new Intl.DateTimeFormat(lang, {
		day: 'numeric',
		month: 'long',
	}).format(day.since)
}

function TripCard({
	trip,
	open,
	...props
}: AssetSheetTripsProps & { trip: TripView; open: boolean }) {
	const { t, i18n } = useTranslation()
	const lang = i18n.language
	const start = formatClockTime(trip.startedAt, lang)
	const end = trip.endedAt ?? props.currentAt ?? props.now
	return (
		<li
			className={cn('rounded-lg border bg-card', open && 'border-primary ring-1 ring-primary')}
			data-testid="trip-card"
		>
			<button
				type="button"
				aria-expanded={open}
				className="flex w-full items-start justify-between gap-3 px-3 py-2.5 text-left text-sm"
				onClick={() => props.onChoose(trip.id)}
			>
				<span className="min-w-0">
					<span className="block truncate font-semibold">
						{trip.destinationName ?? t('workspace.assetSheet.noDestination')}
					</span>
					<span className="block text-muted-foreground">
						{trip.endedAt
							? t('workspace.assetSheet.tripSpan', {
									start,
									end: formatClockTime(trip.endedAt, lang),
								})
							: t('workspace.assetSheet.tripSince', { start })}
					</span>
				</span>
				<span className="shrink-0 text-right">
					<span className="block">{formatDistanceMeters(trip.distanceMeters, lang)}</span>
					<span className="block text-muted-foreground">
						{tripDurationLabel(t, (end.getTime() - trip.startedAt.getTime()) / 1000)}
					</span>
				</span>
			</button>
			{open && <TripDetail trip={trip} {...props} />}
		</li>
	)
}

function TripDetail({ trip, ...props }: AssetSheetTripsProps & { trip: TripView }) {
	const { t, i18n } = useTranslation()
	const lang = i18n.language
	const entries = tripTimeline(trip, props.openPath, props.places, props.currentAt)
	const planned = trip.planned
	return (
		<div className="border-t px-3 py-2.5 text-sm">
			<ol>
				{entries.map((entry, k) => (
					<li
						key={`${entry.kind}-${entry.at?.getTime()}`}
						className="grid grid-cols-[3rem_1rem_1fr]"
					>
						<span className="text-muted-foreground">
							{entry.at ? formatClockTime(entry.at, lang) : ''}
						</span>
						<span className="flex flex-col items-center">
							<span className="mt-1.5 size-2.5 rounded-full border-2 border-primary" />
							{k < entries.length - 1 && <span className="w-px flex-1 bg-border" />}
						</span>
						<span className="pb-2">
							<span className="block">{entryName(t, entry)}</span>
							{(entry.kind === 'stop' || entry.kind === 'gap') && (
								<span className="block text-xs text-muted-foreground">
									{tripDurationLabel(t, entry.durationSeconds)}
								</span>
							)}
						</span>
					</li>
				))}
			</ol>
			<div className="flex items-center justify-between gap-2">
				{planned ? (
					<span className="flex items-center gap-2 text-muted-foreground">
						<span className="w-4 border-t-2 border-dashed border-muted-foreground" aria-hidden />
						{plannedLabel(t, planned, lang)}
					</span>
				) : (
					<span />
				)}
				{props.replayOperationId && (
					<TripReplayLink
						operationId={props.replayOperationId}
						at={trip.startedAt}
						label={t('workspace.assetSheet.replay')}
					/>
				)}
			</div>
		</div>
	)
}

function entryName(t: Translate, entry: TimelineEntry): string {
	switch (entry.kind) {
		case 'departure':
			return entry.name ?? t('workspace.assetSheet.departure')
		case 'arrival':
			return entry.name ?? t('workspace.assetSheet.arrival')
		case 'current':
			return t('workspace.assetSheet.currentPosition')
		case 'stop':
			return entry.name ?? t('workspace.assetSheet.stop')
		case 'gap':
			return t('workspace.assetSheet.gap')
	}
}

function plannedLabel(
	t: Translate,
	planned: NonNullable<TripView['planned']>,
	lang: string,
): string {
	const parts = [
		planned.distanceMeters != null ? formatDistanceMeters(planned.distanceMeters, lang) : null,
		planned.durationSeconds != null ? tripDurationLabel(t, planned.durationSeconds) : null,
	].filter(Boolean)
	return t('workspace.assetSheet.planned', { value: parts.join(', ') })
}
