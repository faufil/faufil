// A Tracker's page in Terrain. Without an interval in the address it lists
// the Suivis of the person's phone (mockup 2601-rejeu-suivi/02); with one, it replays that
// interval (01). The address keeps the interval, so a replay can be bookmarked and shared.
import { useQuery } from '@tanstack/react-query'
import { Link, getRouteApi } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { isValidInterval } from '@/lib/datetime-local'
import { TRACKER_FRESHNESS_REFRESH_INTERVAL_MS, trackerKey } from '@/lib/tracker-freshness'
import { useTRPC } from '@/lib/trpc'

import { PhoneReplay } from './phone-replay'
import { type ReplayPerson, useDeviceLine } from './phone-replay-person'
import { TrackingSessionList } from './tracking-session-list'

const routeApi = getRouteApi('/app-layout/instance-admin/field-supervision/$operationId/$assetId')

export function FieldSupervisionDetailPage() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { operationId, assetId } = routeApi.useParams()
	// `userId` is legitimately null (a beacon carries no User): a search param is
	// either absent or a string, so absent is normalized here, once.
	const { userId: rawUserId, from, to } = routeApi.useSearch()
	const userId = rawUserId ?? null

	// Shares the list page's query: opened from a row, it resolves from the cache.
	const { data } = useQuery(
		trpc.instanceAdmin.listTrackerFreshness.queryOptions(undefined, {
			refetchInterval: TRACKER_FRESHNESS_REFRESH_INTERVAL_MS,
		}),
	)
	const row = data?.find(
		(candidate) => trackerKey(candidate) === trackerKey({ operationId, assetId, userId }),
	)
	// The name comes from the live list, which only holds active Assignments: past that,
	// the title says « Téléphone » rather than guess.
	const name = row?.trackerName ?? null
	const person: ReplayPerson = { operationId, assetId, userId }
	const device = useDeviceLine(userId)
	const phoneTitle = name
		? t('instanceAdmin.replay.phoneOf', { name })
		: userId
			? t('instanceAdmin.replay.phone')
			: t('instanceAdmin.supervision.unknownTracker')
	const interval = from && to ? { from: new Date(from), to: new Date(to) } : null

	if (interval && isValidInterval(interval.from, interval.to)) {
		return (
			<PhoneReplay person={person} phoneTitle={phoneTitle} device={device} interval={interval} />
		)
	}
	return (
		<section className="flex flex-col gap-4">
			<nav aria-label={t('instanceAdmin.replay.breadcrumb')} className="text-sm">
				<Link
					to="/instance-admin/field-supervision"
					className="text-primary underline-offset-2 hover:underline"
				>
					{t('instanceAdmin.nav.field')}
				</Link>
			</nav>
			<header className="flex flex-col gap-1">
				<h1 className="font-heading text-2xl font-semibold">{phoneTitle}</h1>
				{device && <p className="text-sm text-muted-foreground">{device}</p>}
			</header>
			<TrackingSessionList person={person} />
		</section>
	)
}
