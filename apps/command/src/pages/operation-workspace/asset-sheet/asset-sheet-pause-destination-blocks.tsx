import { formatDistanceMeters } from '@faufil/domain'
import { formatAgeSince } from '@faufil/i18n'
import { Pause } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { ICON_COMPONENTS } from '@/components/icon-components'
import { Alert } from '@/components/ui/alert'
import { formatClockTime } from '@/lib/operation-planned-end'
import { resolvePoiColorOnWhite } from '@/lib/poi-marker-color'
import { SheetSection } from './asset-sheet-parts'
import type { AssetSheetNowData } from './asset-sheet-types'

type Destination = NonNullable<AssetSheetNowData['destination']>

// The Pause and Destination blocks of « Maintenant » (maquette 2203,
// captures 03 and 14).

export function PauseAlert({ since }: { since: Date | null }) {
	const { t, i18n } = useTranslation()
	return (
		<Alert variant="info">
			<p className="flex items-center gap-2 font-semibold">
				<Pause className="size-4 shrink-0" aria-hidden />
				{since
					? t('workspace.assetSheet.pausedSince', {
							time: formatClockTime(since, i18n.language),
						})
					: t('workspace.assetSheet.paused')}
			</p>
			<p className="ps-6">{t('workspace.assetSheet.pausedDetail')}</p>
		</Alert>
	)
}

// The POI Type's icon in a ring of its colour, as on the map; nothing for a Moyen.
function PoiTypeBadge({ type }: { type: Destination['poiType'] }) {
	if (!type) return null
	// An unknown icon key (older app, see @faufil/domain's icon.ts) falls back like the POI list.
	const Icon = ICON_COMPONENTS[type.icon] ?? ICON_COMPONENTS.MapPin
	const color = resolvePoiColorOnWhite(type.color) // white disc in both themes, as on the map
	return (
		<span
			role="img"
			aria-label={type.name}
			className="flex size-8 shrink-0 items-center justify-center rounded-full border-2 bg-white"
			style={{ borderColor: color, color }}
		>
			<Icon className="size-4" aria-hidden />
		</span>
	)
}

function NameLine({ destination, children }: { destination: Destination; children: ReactNode }) {
	return (
		<div className="flex items-center gap-3">
			<PoiTypeBadge type={destination.poiType} />
			<div className="min-w-0">
				<p className="text-sm font-medium">{destination.name}</p>
				{children}
			</div>
		</div>
	)
}

export function DestinationBlock({ data }: { data: AssetSheetNowData }) {
	const { t, i18n } = useTranslation()
	const { destination, now } = data
	if (!destination) return null
	const lang = i18n.language
	if (destination.arrivedAt) {
		return (
			<SheetSection title={t('workspace.assetSheet.onSite')}>
				<NameLine destination={destination}>
					<p className="text-sm text-muted-foreground">
						{t('workspace.assetSheet.arrivedAt', {
							time: formatClockTime(destination.arrivedAt, lang),
							age: formatAgeSince(t, destination.arrivedAt, now),
						})}
					</p>
				</NameLine>
			</SheetSection>
		)
	}
	const arrival =
		destination.durationSeconds != null
			? t('workspace.assetSheet.arrivalAround', {
					time: formatClockTime(new Date(now.getTime() + destination.durationSeconds * 1000), lang),
				})
			: null
	const remaining =
		destination.distanceMeters != null
			? t(
					destination.approximate
						? 'workspace.assetSheet.remainingApprox'
						: 'workspace.assetSheet.remaining',
					{ distance: formatDistanceMeters(destination.distanceMeters, lang) },
				)
			: null
	return (
		<SheetSection title={t('workspace.assetSheet.destination')}>
			<NameLine destination={destination}>
				{(arrival || remaining) && (
					<p className="text-sm">{[arrival, remaining].filter(Boolean).join(', ')}</p>
				)}
			</NameLine>
			{destination.progress != null && (
				<div aria-hidden className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
					<div
						className="h-full rounded-full bg-blue-600"
						style={{ width: `${Math.round(destination.progress * 100)}%` }}
					/>
				</div>
			)}
			<p className="mt-2 text-sm text-muted-foreground">
				{destination.acknowledgedAt
					? t('workspace.assetSheet.departedSeenAt', {
							time: formatClockTime(destination.startedAt, lang),
							seen: formatClockTime(destination.acknowledgedAt, lang),
						})
					: t('workspace.assetSheet.departedAt', {
							time: formatClockTime(destination.startedAt, lang),
						})}
			</p>
		</SheetSection>
	)
}
