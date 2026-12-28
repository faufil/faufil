import { formatDistanceMeters } from '@faufil/domain'
import { formatAgeSince } from '@faufil/i18n'
import { Check, Copy, Crosshair } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { formatSpeedKmh } from '@/lib/asset-marker'
import { lastSeenTone } from '@/lib/moyen-secondary-line'

import { formatClockTime } from '@/lib/operation-planned-end'
import { smsViaText } from '../sms-receipts'
import { SheetFact, SheetFacts, SheetSection } from './asset-sheet-parts'
import type { AssetSheetNowData } from './asset-sheet-types'

const TONE_CLASS = {
	muted: undefined,
	warning: 'font-semibold text-warning-foreground',
	danger: 'font-semibold text-red-700 dark:text-red-300',
} as const

// « Position »: age, accuracy, speed and coordinates to copy. During a Pause only
// the last reading before it; without any reading, « Placer sur la carte ».
export function AssetSheetPosition({
	data,
	paused,
	onPlaceOnMap,
}: {
	data: AssetSheetNowData
	paused: boolean
	onPlaceOnMap: (() => void) | null
}) {
	const { t, i18n } = useTranslation()
	const { position, now } = data
	const title = t('workspace.assetSheet.position')
	if (!position) {
		return (
			<SheetSection title={title}>
				<p className="text-sm text-muted-foreground">{t('workspace.assetSheet.noPosition')}</p>
				{onPlaceOnMap && (
					<Button variant="outline" size="sm" className="mt-2" onClick={onPlaceOnMap}>
						<Crosshair />
						{t('workspace.equipes.placeOnMap')}
					</Button>
				)}
			</SheetSection>
		)
	}
	if (paused) {
		return (
			<SheetSection title={title}>
				<SheetFacts>
					<SheetFact label={t('workspace.assetSheet.beforePause')}>
						{formatClockTime(position.capturedAt, i18n.language)}
					</SheetFact>
				</SheetFacts>
			</SheetSection>
		)
	}
	const tone = lastSeenTone(now.getTime() - position.capturedAt.getTime(), data.statusCode)
	const speed = formatSpeedKmh(position.speed)
	return (
		<SheetSection title={title}>
			<SheetFacts>
				<SheetFact label={t('workspace.assetSheet.received')} valueClassName={TONE_CLASS[tone]}>
					{t('workspace.assetSheet.ago', { age: formatAgeSince(t, position.capturedAt, now) })}
					{position.sms && ` · ${smsViaText(t, i18n.language, position.sms)}`}
				</SheetFact>
				{position.accuracy != null && (
					<SheetFact label={t('workspace.assetSheet.accuracy')}>
						{formatDistanceMeters(position.accuracy, i18n.language)}
					</SheetFact>
				)}
				{speed != null && (
					<SheetFact label={t('workspace.assetSheet.speed')}>
						{speed === 0
							? t('workspace.assetSheet.stopped')
							: t('workspace.assetSheet.speedKmh', { speed })}
					</SheetFact>
				)}
				<SheetFact label={t('workspace.assetSheet.coordinates')}>
					<Coordinates lat={position.lat} lon={position.lon} />
				</SheetFact>
			</SheetFacts>
		</SheetSection>
	)
}

function Coordinates({ lat, lon }: { lat: number; lon: number }) {
	const { t } = useTranslation()
	const [copied, setCopied] = useState(false)
	const text = `${lat.toFixed(5)}, ${lon.toFixed(5)}`
	return (
		<>
			<span className="tabular-nums">{text}</span>
			<Button
				variant="ghost"
				size="icon-xs"
				aria-label={t('workspace.assetSheet.copyCoordinates')}
				title={t('workspace.assetSheet.copyCoordinates')}
				onClick={() => {
					void navigator.clipboard?.writeText(text).then(() => {
						setCopied(true)
						setTimeout(() => setCopied(false), 2000)
					})
				}}
			>
				{copied ? <Check /> : <Copy />}
			</Button>
		</>
	)
}
