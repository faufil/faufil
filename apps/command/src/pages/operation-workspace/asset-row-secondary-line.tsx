import type { AssetStatusCode } from '@faufil/domain'
import { formatAge } from '@faufil/i18n'
import { BatteryLow, BatteryMedium, MapPin, MoveRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import type { DispatchProgress } from '@/lib/dispatch-progress'
import type { MoyenAlarm } from '@/lib/moyen-alarm'
import { type SecondaryPart, isLowBattery, secondaryLineParts } from '@/lib/moyen-secondary-line'
import { formatDistanceMeters } from '@/lib/route-visualization'
import { statusChip } from '@/lib/status-badge-style'
import { cn } from '@/lib/utils'

import type { SoloOutingRow } from './alert-presentation'
import { AlarmPill, SoloOutingChip, TONE_CLASS } from './asset-row-chips'
import { seconds } from './solo-outing-tip'

type Translate = (key: string, options?: Record<string, unknown>) => string

// Minute-level labels (« Vu il y a 14 min ») move with no data arriving: one slow tick per row.
export function useNow(refreshMs = 30_000): number {
	const [now, setNow] = useState(() => Date.now())
	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), refreshMs)
		return () => clearInterval(timer)
	}, [refreshMs])
	return now
}

function distanceText(part: Extract<SecondaryPart, { kind: 'destination' }>, lng: string) {
	if (part.distanceMeters == null) return null
	return `${part.approximate ? '~' : ''}${formatDistanceMeters(part.distanceMeters, lng)}`
}

// One full sentence per element: the line's tooltip reads as prose.
function partTooltip(t: Translate, part: SecondaryPart, now: number, locale: string): string {
	switch (part.kind) {
		case 'destination': {
			if (part.distanceMeters == null) return t('workspace.moyenLine.enRoute', { name: part.name })
			const distance = formatDistanceMeters(part.distanceMeters, locale)
			if (part.approximate || part.durationSeconds == null) {
				return t('workspace.moyenLine.enRouteApprox', { name: part.name, distance })
			}
			return t('workspace.moyenLine.enRouteEta', {
				name: part.name,
				distance,
				eta: formatAge(t, part.durationSeconds),
			})
		}
		case 'onSite':
			return part.since
				? t('workspace.moyenLine.onSiteSince', {
						name: part.name,
						age: formatAge(t, seconds(now - part.since.getTime())),
					})
				: t('workspace.moyenLine.onSite', { name: part.name })
		case 'battery':
			return t('workspace.moyenLine.lowestBattery', { percent: Math.round(part.lowestBattery) })
		case 'lastSeen':
			return part.since
				? t('workspace.moyenLine.lastContact', {
						age: formatAge(t, seconds(now - part.since.getTime())),
					})
				: t('workspace.presence.never')
	}
}

function PartView({ part, now }: { part: SecondaryPart; now: number }) {
	const { t, i18n } = useTranslation()
	switch (part.kind) {
		case 'destination': {
			const distance = distanceText(part, i18n.language)
			return (
				<span className="flex min-w-0 items-center gap-1" data-testid="moyen-destination">
					<MoveRight className="size-3 shrink-0" aria-hidden />
					<span className="truncate">{part.name}</span>
					{distance && (
						<span className="shrink-0 whitespace-nowrap">
							{distance}
							{!part.approximate && part.durationSeconds != null && (
								<> · {formatAge(t, part.durationSeconds)}</>
							)}
						</span>
					)}
				</span>
			)
		}
		case 'onSite':
			return (
				<span className="flex min-w-0 items-center gap-1" data-testid="moyen-on-site">
					<MapPin className="size-3 shrink-0" aria-hidden />
					<span className="truncate">{part.name}</span>
					{part.since && (
						<span className="shrink-0 whitespace-nowrap">
							· {formatAge(t, seconds(now - part.since.getTime()))}
						</span>
					)}
				</span>
			)
		case 'battery':
			// The crew shows as photos on line 1: only its lowest battery is left here.
			return (
				<span
					className={cn(
						'flex h-4 shrink-0 items-center gap-0.5 whitespace-nowrap',
						isLowBattery(part.lowestBattery) && TONE_CLASS.warning,
					)}
					data-testid="moyen-battery"
				>
					{isLowBattery(part.lowestBattery) ? (
						<BatteryLow className="size-3" aria-hidden />
					) : (
						<BatteryMedium className="size-3" aria-hidden />
					)}
					{t('workspace.equipes.batteryPercent', { percent: Math.round(part.lowestBattery) })}
				</span>
			)
		case 'lastSeen':
			return (
				<span
					className={cn('shrink-0 whitespace-nowrap', TONE_CLASS[part.tone])}
					data-testid="moyen-last-seen"
					data-tone={part.tone}
				>
					{part.since
						? t('workspace.moyenLine.lastSeen', {
								age: formatAge(t, seconds(now - part.since.getTime())),
							})
						: t('workspace.presence.never')}
				</span>
			)
	}
}

export interface AssetRowSecondaryLineProps {
	status: { code: AssetStatusCode | null; label: string | null; color: string } | undefined
	dispatch: DispatchProgress | null
	lowestBattery: number | null
	lastCapturedAt: Date | undefined
	soloOuting: SoloOutingRow | undefined
	alarm?: MoyenAlarm
}

// Line 2 of a Moyen's card: Sortie en solo, status badge, then the
// context the status calls for. Whole line carries one sentence as its tooltip.
export function AssetRowSecondaryLine({
	status,
	dispatch,
	lowestBattery,
	lastCapturedAt,
	soloOuting,
	alarm,
}: AssetRowSecondaryLineProps) {
	const { t, i18n } = useTranslation()
	const now = useNow()
	const lng = i18n.language
	// While an alarm is open its pill tooltip carries the last position: no « Vu il y a ».
	const parts = secondaryLineParts({
		statusCode: status?.code,
		destination: dispatch,
		lowestBattery,
		lastCapturedAt,
		now,
	}).filter((part) => !(alarm && part.kind === 'lastSeen'))
	// The whole line reads as one sentence: each element's, in order.
	const tooltip = parts.map((part) => partTooltip(t, part, now, lng)).join('. ') || undefined

	return (
		<div
			className="flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground"
			data-testid="asset-row-line-2"
		>
			{alarm ? (
				<AlarmPill alarm={alarm} outing={soloOuting} lastCapturedAt={lastCapturedAt} now={now} />
			) : (
				soloOuting && <SoloOutingChip outing={soloOuting} now={now} />
			)}
			{/* `contents`: the native title spans the badge and the parts, not the pill or chip,
			   which carry their own tooltip. */}
			<span className="contents" title={tooltip}>
				{status && (
					<Badge {...statusChip(status.color, 'shrink-0 border-transparent text-[10px]')}>
						{status.label}
					</Badge>
				)}
				{parts.map((part) => (
					<PartView key={part.kind} part={part} now={now} />
				))}
			</span>
		</div>
	)
}
