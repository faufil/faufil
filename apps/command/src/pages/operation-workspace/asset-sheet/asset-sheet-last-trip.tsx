import { formatDistanceMeters } from '@faufil/domain'
import { useTranslation } from 'react-i18next'

import { formatClockTime } from '@/lib/operation-planned-end'

import { SheetSection, tripDurationLabel } from './asset-sheet-parts'
import type { AssetSheetNowData } from './asset-sheet-types'

// « Dernier trajet » of the « Maintenant » tab. « Voir le trajet » opens « Trajets ».
export function AssetSheetLastTrip({
	trip,
	onOpen,
}: { trip: AssetSheetNowData['lastTrip']; onOpen: (() => void) | null }) {
	const { t, i18n } = useTranslation()
	if (!trip) return null
	const lang = i18n.language
	const end = trip.endedAt ?? null
	return (
		<SheetSection
			title={t('workspace.assetSheet.lastTrip')}
			action={onOpen ? { label: t('workspace.assetSheet.seeTrip'), onClick: onOpen } : null}
		>
			<div className="flex items-start justify-between gap-3 text-sm">
				<div className="min-w-0">
					<p className="truncate">
						{trip.destinationName ?? t('workspace.assetSheet.noDestination')}
					</p>
					<p className="text-xs text-muted-foreground">
						{end
							? t('workspace.assetSheet.tripSpan', {
									start: formatClockTime(trip.startedAt, lang),
									end: formatClockTime(end, lang),
								})
							: t('workspace.assetSheet.tripSince', {
									start: formatClockTime(trip.startedAt, lang),
								})}
					</p>
				</div>
				<div className="text-right">
					<p>{formatDistanceMeters(trip.distanceMeters, lang)}</p>
					{end && (
						<p className="text-xs text-muted-foreground">
							{tripDurationLabel(t, (end.getTime() - trip.startedAt.getTime()) / 1000)}
						</p>
					)}
				</div>
			</div>
		</SheetSection>
	)
}
