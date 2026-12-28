import { estimatedDuration } from '@faufil/domain'
import { formatAgeSince, formatDuration } from '@faufil/i18n'
import { ArrowRight, Siren, TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { lastSeenTone } from '@/lib/moyen-secondary-line'
import { formatClockTime } from '@/lib/operation-planned-end'
import { AssetSheetCrew } from './asset-sheet-crew'
import { AssetSheetLastMessage, AssetSheetLastTrip } from './asset-sheet-now-blocks'
import { SheetFact, SheetFacts, SheetSection } from './asset-sheet-parts'
import { DestinationBlock, PauseAlert } from './asset-sheet-pause-destination-blocks'
import { AssetSheetPosition } from './asset-sheet-position'
import type { AssetSheetNowActions, AssetSheetNowData } from './asset-sheet-types'

interface NowProps {
	data: AssetSheetNowData
	actions: AssetSheetNowActions
}

// « Maintenant »: what presses first (Alerte, silence, Pause), then
// where the Moyen goes, its Sortie en solo, its Tournée, its position, its crew, its last
// message and its last Trajet (none while a Dépêche is under way: asset-sheet-data.ts). A
// block with nothing to say is absent.
export function AssetSheetNow({ data, actions }: NowProps) {
	const paused = data.statusCode === 'unavailable'
	return (
		<div>
			<UrgentBlocks data={data} actions={actions} paused={paused} />
			<DestinationBlock data={data} />
			<SoloOutingBlock data={data} actions={actions} />
			<TourBlock data={data} actions={actions} />
			<AssetSheetPosition data={data} paused={paused} onPlaceOnMap={actions.onPlaceOnMap} />
			<AssetSheetCrew crew={data.crew} actions={actions} />
			<AssetSheetLastMessage message={data.lastMessage} onReply={actions.onReply} />
			<AssetSheetLastTrip trip={data.lastTrip} onOpen={actions.onOpenTrips ?? null} />
		</div>
	)
}

export function UrgentBlocks({ data, actions, paused }: NowProps & { paused: boolean }) {
	const { alarm, position, now } = data
	const staleTone =
		position && !paused && !alarm
			? lastSeenTone(now.getTime() - position.capturedAt.getTime(), data.statusCode)
			: 'muted'
	if (!alarm && staleTone === 'muted' && !paused) return null
	return (
		<div className="space-y-2 px-4 pt-3">
			{alarm && <AlarmAlert data={data} alarm={alarm} actions={actions} />}
			{staleTone !== 'muted' && <StaleAlert data={data} />}
			{paused && <PauseAlert since={data.pausedSince ?? null} />}
		</div>
	)
}

function AlarmAlert({
	data,
	alarm,
	actions,
}: NowProps & { alarm: NonNullable<AssetSheetNowData['alarm']> }) {
	const { t, i18n } = useTranslation()
	const { checkIn, position } = data
	const sos = alarm.cause === 'sos'
	let detail: string | null = null
	if (checkIn && alarm.cause === 'check_in_missed') {
		const graceEnd = new Date(checkIn.dueAt.getTime() + checkIn.graceMinutes * 60_000)
		detail = t('workspace.assetSheet.checkInDue', {
			due: formatClockTime(checkIn.dueAt, i18n.language),
			grace: formatClockTime(graceEnd, i18n.language),
		})
	} else if (position) {
		detail = t('workspace.assetSheet.lastPositionAt', {
			time: formatClockTime(position.capturedAt, i18n.language),
		})
	}
	return (
		<Alert variant={sos ? 'sos' : 'destructive'}>
			<p className="flex items-center gap-2 font-semibold">
				<Siren className="size-4 shrink-0" aria-hidden />
				{t('workspace.assetSheet.alarmSince', {
					cause: t(`workspace.alerts.cause.${alarm.cause}`),
					age: formatAgeSince(t, alarm.openedAt, data.now),
				})}
			</p>
			{detail && <p className="ps-6">{detail}</p>}
			{(actions.onAcknowledgeAlert || actions.dispatchToAlarm) && (
				<div className="mt-2 flex flex-wrap gap-2 ps-6">
					{actions.onAcknowledgeAlert && (
						<Button
							size="sm"
							variant={sos ? 'secondary' : 'default'}
							className={sos ? undefined : 'bg-red-700 text-white hover:bg-red-800'}
							onClick={actions.onAcknowledgeAlert}
						>
							{t('workspace.alerts.acknowledge')}
						</Button>
					)}
					{actions.dispatchToAlarm}
				</div>
			)}
		</Alert>
	)
}

function StaleAlert({ data }: { data: AssetSheetNowData }) {
	const { t, i18n } = useTranslation()
	const { position, now } = data
	if (!position) return null
	const batteries = data.crew.flatMap((member) => (member.battery == null ? [] : [member.battery]))
	const time = formatClockTime(position.capturedAt, i18n.language)
	return (
		<Alert variant="warning">
			<p className="flex items-center gap-2 font-semibold">
				<TriangleAlert className="size-4 shrink-0" aria-hidden />
				{t('workspace.assetSheet.staleTitle', { age: formatAgeSince(t, position.capturedAt, now) })}
			</p>
			<p className="ps-6">
				{batteries.length > 0
					? t('workspace.assetSheet.staleDetailBattery', { time, percent: Math.min(...batteries) })
					: t('workspace.assetSheet.lastPositionAt', { time })}
			</p>
		</Alert>
	)
}

export function SoloOutingBlock({ data, actions }: NowProps) {
	const { t, i18n } = useTranslation()
	const { soloOuting, now, alarm } = data
	if (!soloOuting) return null
	const lang = i18n.language
	const untilNext = soloOuting.nextCheckInDueAt.getTime() - now.getTime()
	return (
		<SheetSection
			title={t('workspace.assetSheet.soloOuting')}
			action={
				actions.onEndSoloOuting
					? { label: t('workspace.assetSheet.end'), onClick: actions.onEndSoloOuting }
					: null
			}
		>
			<SheetFacts>
				{!alarm && untilNext > 0 && (
					<SheetFact label={t('workspace.assetSheet.nextCheckIn')}>
						{t('workspace.assetSheet.inDuration', {
							duration: formatDuration(t, estimatedDuration(untilNext / 1000)),
						})}
					</SheetFact>
				)}
				{soloOuting.lastCheckInAt && (
					<SheetFact label={t('workspace.assetSheet.lastCheckIn')}>
						{formatClockTime(soloOuting.lastCheckInAt, lang)}
					</SheetFact>
				)}
				<SheetFact label={t('workspace.assetSheet.plannedEnd')}>
					{formatClockTime(soloOuting.plannedEndAt, lang)}
				</SheetFact>
			</SheetFacts>
		</SheetSection>
	)
}

export function TourBlock({ data, actions }: NowProps) {
	const { t } = useTranslation()
	if (data.tourStops.length === 0) return null
	return (
		<SheetSection
			title={t('workspace.assetSheet.nextPoints')}
			action={
				actions.routingLink
					? { label: t('workspace.assetSheet.viewRouting'), link: actions.routingLink }
					: null
			}
		>
			<ol className="list-inside list-decimal space-y-1 text-sm">
				{data.tourStops.map((stop) => (
					<li key={stop.id}>{stop.name}</li>
				))}
			</ol>
			{actions.onSendToNextPoint && (
				<Button
					variant="outline"
					size="sm"
					className="mt-2 w-full"
					onClick={actions.onSendToNextPoint}
				>
					<ArrowRight />
					{t('workspace.assetSheet.sendToNextPoint')}
				</Button>
			)}
		</SheetSection>
	)
}
