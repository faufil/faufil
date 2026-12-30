import { estimatedDuration, formatDistanceMeters } from '@faufil/domain'
import { formatAgeSince, formatDuration } from '@faufil/i18n'
import { UserMinus, UserPlus } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { isLowBattery } from '@/lib/moyen-secondary-line'
import { formatClockTime } from '@/lib/operation-planned-end'
import { cn } from '@/lib/utils'

import type { AssetRowItemProps } from '../asset-row-item'
import { SoloOutingBlock, TourBlock, UrgentBlocks } from '../asset-sheet/asset-sheet-now'
import { AssetSheetLastMessage, AssetSheetLastTrip } from '../asset-sheet/asset-sheet-now-blocks'
import { AssetSheetPosition } from '../asset-sheet/asset-sheet-position'
import { StatusPill } from '../asset-sheet/asset-sheet-status-pill'
import type { AssetSheetNowActions, AssetSheetNowData } from '../asset-sheet/asset-sheet-types'
import { NoUserLabel } from '../no-user'

interface PhoneNowProps {
	data: AssetSheetNowData
	actions: AssetSheetNowActions
	rowProps: AssetRowItemProps
	// A closed Operation's sheet has no gesture left.
	withActions: boolean
}

// « Maintenant » on a phone (maquette 2557, capture 03): what presses first
// (Alerte, silence, Pause), then one line each for the status, the destination with
// « Annuler », the crew (add or remove a person) and the battery, then the desktop's other
// blocks. The same data and gestures as asset-sheet-now.tsx.
export function PhoneAssetSheetNow({ data, actions, rowProps, withActions }: PhoneNowProps) {
	const { t } = useTranslation()
	const paused = data.statusCode === 'unavailable'
	const { canManage, isReadOnlyViewer, editRefused } = rowProps.presentation
	const canEdit = withActions && canManage && !isReadOnlyViewer && !editRefused
	return (
		<div>
			<UrgentBlocks data={data} actions={actions} paused={paused} />
			<div className="px-4">
				<PhoneSheetLine label={t('workspace.equipes.status')}>
					<StatusPill rowProps={rowProps} editable={canEdit} />
				</PhoneSheetLine>
				<DestinationLine
					data={data}
					onCancel={withActions ? rowProps.handlers.onRecallDestination : null}
				/>
				<CrewLines
					data={data}
					actions={actions}
					onRemove={canEdit ? rowProps.handlers.onUnassignUser : null}
				/>
				<BatteryLine crew={data.crew} />
			</div>
			<SoloOutingBlock data={data} actions={actions} />
			<TourBlock data={data} actions={actions} />
			<AssetSheetPosition data={data} paused={paused} onPlaceOnMap={actions.onPlaceOnMap} />
			<AssetSheetLastMessage message={data.lastMessage} onReply={actions.onReply} />
			<AssetSheetLastTrip trip={data.lastTrip} onOpen={actions.onOpenTrips ?? null} />
		</div>
	)
}

/** A line of the sheet: its label on the left, its value or button on the right. */
function PhoneSheetLine({
	label,
	children,
	className,
}: {
	label: ReactNode
	children?: ReactNode
	className?: string
}) {
	return (
		<div className={cn('flex min-h-12 items-center gap-3 border-b py-2', className)}>
			<div className="min-w-0 flex-1 text-muted-foreground">{label}</div>
			{children}
		</div>
	)
}

type Destination = NonNullable<AssetSheetNowData['destination']>
type Translate = ReturnType<typeof useTranslation>['t']

function DestinationLine({
	data,
	onCancel,
}: {
	data: AssetSheetNowData
	onCancel: (() => void) | null | undefined
}) {
	const { t, i18n } = useTranslation()
	const { destination, now } = data
	if (!destination) return null
	const title = t(
		destination.arrivedAt ? 'workspace.assetSheet.onSite' : 'workspace.assetSheet.destination',
	)
	const { detail, since } = destinationTexts(t, i18n.language, destination, now)
	return (
		<section aria-label={title} className="flex items-center gap-3 border-b py-2">
			<div className="min-w-0 flex-1">
				<p className="text-sm text-muted-foreground">{title}</p>
				<p className="font-semibold break-words">{destination.name}</p>
				{detail && <p className="text-sm">{detail}</p>}
				<p className="text-xs text-muted-foreground">{since}</p>
			</div>
			{onCancel && (
				<Button
					variant="outline"
					className="h-10 shrink-0"
					aria-label={t('workspace.equipes.recallDestination')}
					onClick={onCancel}
				>
					{t('common.cancel')}
				</Button>
			)}
		</section>
	)
}

// « 921 m · 15 min » under the name, then when the Moyen left or arrived.
function destinationTexts(
	t: Translate,
	lang: string,
	destination: Destination,
	now: Date,
): { detail: string | null; since: string } {
	const { arrivedAt, startedAt, acknowledgedAt } = destination
	if (arrivedAt) {
		const age = formatAgeSince(t, arrivedAt, now)
		return {
			detail: null,
			since: t('workspace.assetSheet.arrivedAt', { time: formatClockTime(arrivedAt, lang), age }),
		}
	}
	const distance =
		destination.distanceMeters != null
			? `${destination.approximate ? '~' : ''}${formatDistanceMeters(destination.distanceMeters, lang)}`
			: null
	const duration =
		destination.durationSeconds != null
			? formatDuration(t, estimatedDuration(destination.durationSeconds))
			: null
	const time = formatClockTime(startedAt, lang)
	return {
		detail: [distance, duration].filter(Boolean).join(' · ') || null,
		since: acknowledgedAt
			? t('workspace.assetSheet.departedSeenAt', {
					time,
					seen: formatClockTime(acknowledgedAt, lang),
				})
			: t('workspace.assetSheet.departedAt', { time }),
	}
}

// « Équipage »: each person opens their own sheet, and whoever manages the Moyen adds
// or removes a person here, without the list's drag and drop.
function CrewLines({
	data,
	actions: { assignPerson, onOpenPerson },
	onRemove,
}: {
	data: AssetSheetNowData
	actions: AssetSheetNowActions
	onRemove: ((userId: string) => void) | null
}) {
	const { t, i18n } = useTranslation()
	const title = t('workspace.assetSheet.crew')
	const add = assignPerson?.(
		<Button variant="ghost" size="icon" aria-label={t('workspace.equipes.assignPerson')}>
			<UserPlus />
		</Button>,
	)
	return (
		<section aria-label={title} className="border-b py-2">
			<div className="flex min-h-8 items-center gap-3">
				<p className="min-w-0 flex-1 text-muted-foreground">{title}</p>
				{data.crew.length === 0 && (
					<NoUserLabel className="text-sm text-muted-foreground" testId="asset-sheet-no-user" />
				)}
				{add}
			</div>
			{data.crew.length > 0 && (
				<ul className="mt-1 space-y-1">
					{data.crew.map((member) => (
						<li key={member.userId} className="flex items-center gap-2">
							<CrewMemberName
								name={member.name}
								since={t('workspace.assetSheet.aboardSince', {
									time: formatClockTime(member.since, i18n.language),
								})}
								onOpen={onOpenPerson ? () => onOpenPerson(member.userId) : null}
							/>
							{onRemove && (
								<Button
									variant="ghost"
									size="icon"
									className="shrink-0"
									aria-label={t('workspace.phone.assetSheet.unassign', { name: member.name })}
									onClick={() => onRemove(member.userId)}
								>
									<UserMinus />
								</Button>
							)}
						</li>
					))}
				</ul>
			)}
		</section>
	)
}

function CrewMemberName({
	name,
	since,
	onOpen,
}: {
	name: string
	since: string
	onOpen: (() => void) | null
}) {
	const { t } = useTranslation()
	const body = (
		<>
			<span className="block truncate font-medium">{name}</span>
			<span className="block text-xs text-muted-foreground">{since}</span>
		</>
	)
	const className = 'min-w-0 flex-1 rounded-md py-1 text-left'
	if (!onOpen) return <div className={className}>{body}</div>
	return (
		<button
			type="button"
			className={cn(className, '-mx-1 px-1 active:bg-muted')}
			aria-label={t('workspace.personSheet.open', { name })}
			onClick={onOpen}
		>
			{body}
		</button>
	)
}

// The lowest battery aboard, with whose phone it is when several report one. Each person's
// own battery is on their sheet.
function BatteryLine({ crew }: { crew: AssetSheetNowData['crew'] }) {
	const { t } = useTranslation()
	const readings = crew.flatMap((member) =>
		member.battery == null ? [] : [{ name: member.name, battery: member.battery }],
	)
	if (readings.length === 0) return null
	const lowest = readings.reduce((low, reading) => (reading.battery < low.battery ? reading : low))
	const percent = t('workspace.assetSheet.percent', { percent: lowest.battery })
	return (
		<PhoneSheetLine label={t('workspace.assetSheet.battery')}>
			<span
				className={cn(
					'min-w-0 truncate text-right',
					isLowBattery(lowest.battery) && 'font-semibold text-red-700 dark:text-red-300',
				)}
			>
				{readings.length > 1
					? t('workspace.phone.assetSheet.batteryOf', { percent, name: lowest.name })
					: percent}
			</span>
		</PhoneSheetLine>
	)
}
