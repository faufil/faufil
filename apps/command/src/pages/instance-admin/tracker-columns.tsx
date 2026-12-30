import { formatAge } from '@faufil/i18n'
import { Link } from '@tanstack/react-router'
import { MoreHorizontal, Radio } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { DataTableColumn } from '@/components/data-table'
import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { FreshnessTier } from '@/lib/filter-trackers'
import type { FreshnessRow } from '@/lib/tracker-freshness'

import { AdminPersonAvatar, NAME_LINK } from './admin-person'
import { formatAgo } from './admin-pills'

const key = 'instanceAdmin.supervision'

// A tier's dot, in the semantic tokens (index.css): it follows light and dark.
const TIER_COLOR: Record<FreshnessTier, string> = {
	fresh: 'var(--primary)',
	warning: 'var(--warning)',
	silent: 'var(--destructive)',
}

// A Tracker is (Operation, Asset, User): `userId` rides in the search.
const trackerDetail = (row: FreshnessRow) =>
	({
		to: '/instance-admin/field-supervision/$operationId/$assetId',
		params: { operationId: row.operationId, assetId: row.assetId },
		search: { userId: row.userId ?? undefined },
	}) as const

function useTrackerName() {
	const { t } = useTranslation()
	return (row: FreshnessRow) => row.trackerName ?? t(`${key}.unknownTracker`)
}

// (mockup admin-08) One Operation's columns; a Tracker without a user shows a beacon.
export function useTrackerColumns(): DataTableColumn<FreshnessRow>[] {
	const { t } = useTranslation()
	const trackerName = useTrackerName()
	return [
		{
			key: 'tracker',
			header: t(`${key}.columns.tracker`),
			cell: (row) => (
				<span className="flex max-w-64 items-center gap-2">
					{row.userId ? (
						<AdminPersonAvatar name={trackerName(row)} image={row.trackerImage} size={24} />
					) : (
						<span
							aria-hidden
							className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
						>
							<Radio className="size-3.5" />
						</span>
					)}
					<Link {...trackerDetail(row)} className={NAME_LINK}>
						{trackerName(row)}
					</Link>
				</span>
			),
		},
		{
			key: 'asset',
			header: t(`${key}.columns.asset`),
			cell: (row) => <span className="block max-w-48 truncate">{row.assetName}</span>,
		},
		{
			key: 'tier',
			header: t(`${key}.columns.tier`),
			cell: (row) => (
				<span className="flex items-center gap-2 whitespace-nowrap">
					<span
						aria-hidden
						className="size-2 shrink-0 rounded-full"
						style={{ backgroundColor: TIER_COLOR[row.tier] }}
					/>
					{t(`${key}.tier.${row.tier}`)}
				</span>
			),
		},
		{
			key: 'lastReceived',
			header: t(`${key}.columns.lastReceived`),
			kind: 'number',
			cell: (row) => formatAgo(t, row.lastReceivedAt, `${key}.never`),
		},
		{
			key: 'lag',
			header: t(`${key}.columns.lag`),
			kind: 'number',
			// 13 s / 2 min / 1 h, like the column next to it, not a raw « 3600 s ».
			cell: (row) => (row.lagSeconds != null ? formatAge(t, row.lagSeconds) : '—'),
		},
	]
}

export function TrackerMenu({ row }: { row: FreshnessRow }) {
	const { t } = useTranslation()
	const trackerName = useTrackerName()
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					variant="ghost"
					size="icon-xs"
					aria-label={t(`${key}.menu.trigger`, { tracker: trackerName(row) })}
				>
					<MoreHorizontal />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				<DropdownMenuItem asChild>
					<Link {...trackerDetail(row)}>{t(`${key}.menu.openDetail`)}</Link>
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	)
}
