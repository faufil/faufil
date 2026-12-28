import { ageDuration, durationCount } from '@faufil/domain'
import { formatAge } from '@faufil/i18n'
import { MoveRight, WifiOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { MoyenAlarm } from '@/lib/moyen-alarm'
import { lastSeenTone, soloChip } from '@/lib/moyen-secondary-line'
import { statusText } from '@/lib/status-badge-style'
import { cn } from '@/lib/utils'

import { AlarmPill, TONE_CLASS } from './asset-row-chips'
import {
	CONTACT_COLUMN,
	ETA_COLUMN,
	STATUS_COLUMN,
	compactEtaSeconds,
} from './asset-row-compact-columns'
import type { AssetRowItemProps } from './asset-row-item'
import { useNow } from './asset-row-secondary-line'
import { clock, soloOutingTitle } from './solo-outing-tip'

// « 14 m », « 2 h », « 3 j »: the age in the few characters the column has.
function shortAge(
	t: (key: string, options?: Record<string, unknown>) => string,
	milliseconds: number,
): string {
	const display = ageDuration(Math.max(0, Math.round(milliseconds / 1000)))
	if (display.unit === 'lessThanMinute' || display.unit === 'seconds') {
		return t('workspace.compact.age.underOneMinute')
	}
	return t(`workspace.compact.age.${display.unit}`, { count: durationCount(display) })
}

// « Contact »: the age of the last position, or the Check-in delay during a Sortie en solo.
function ContactCell({ asset }: Pick<AssetRowItemProps, 'asset'>) {
	const { t, i18n } = useTranslation()
	const now = useNow()
	const { row, statuses, position, soloOuting } = asset

	if (soloOuting) {
		const chip = soloChip(soloOuting, false, now)
		return (
			<span
				data-testid="compact-contact"
				data-state={chip.state}
				data-tone={chip.tone}
				title={soloOutingTitle(t, soloOuting, chip, i18n.language)}
				className={cn(CONTACT_COLUMN, TONE_CLASS[chip.tone])}
			>
				{chip.state === 'noNetwork' ? (
					<>
						<WifiOff className="mr-0.5 inline size-3" aria-hidden />
						{clock(chip.until, i18n.language)}
					</>
				) : chip.state === 'ok' ? (
					shortAge(t, chip.remainingMs)
				) : (
					`+${shortAge(t, chip.overdueMs)}`
				)}
			</span>
		)
	}

	const ageMs = position ? now - new Date(position.lastCapturedAt).getTime() : null
	const statusCode = statuses.find((s) => s.id === row.statusId)?.code
	const tone = ageMs === null ? 'muted' : lastSeenTone(ageMs, statusCode)
	return (
		<span
			data-testid="compact-contact"
			data-tone={tone}
			title={
				ageMs === null
					? t('workspace.presence.never')
					: t('workspace.moyenLine.lastContact', {
							age: formatAge(t, Math.max(0, Math.round(ageMs / 1000))),
						})
			}
			className={cn(CONTACT_COLUMN, TONE_CLASS[tone])}
		>
			{ageMs === null ? '—' : shortAge(t, ageMs)}
		</span>
	)
}

// ETA (when a visible row has one), Contact and Statut: a Moyen without an alarm.
export function StatusCells({ asset, eta }: Pick<AssetRowItemProps, 'asset'> & { eta: boolean }) {
	const { t } = useTranslation()
	const { row, statuses, dispatchProgress } = asset
	const status = statuses.find((s) => s.id === row.statusId)
	const etaSeconds = compactEtaSeconds(status?.code, dispatchProgress)

	return (
		<>
			{eta && (
				<span
					data-testid="compact-eta"
					// Blue: the En route status' own colour.
					{...statusText(status?.color, ETA_COLUMN)}
				>
					{etaSeconds != null && (
						<>
							<MoveRight className="mr-0.5 inline size-3" aria-hidden />
							{formatAge(t, etaSeconds)}
						</>
					)}
				</span>
			)}
			<ContactCell asset={asset} />
			<span
				data-testid="compact-status"
				{...statusText(status?.color, cn(STATUS_COLUMN, 'font-semibold'))}
				title={status?.label ?? undefined}
			>
				{status?.label}
			</span>
		</>
	)
}

// The card's alarm pill. Its words need more room than Statut alone, so it also
// takes ETA and Contact; its tooltip carries the last position.
export function AlarmCell({
	asset,
	alarm,
}: Pick<AssetRowItemProps, 'asset'> & { alarm: MoyenAlarm }) {
	const now = useNow()
	const { soloOuting, position } = asset
	return (
		<span data-testid="compact-alarm" className="flex shrink-0 justify-end">
			<AlarmPill
				alarm={alarm}
				outing={soloOuting}
				lastCapturedAt={position ? new Date(position.lastCapturedAt) : undefined}
				now={now}
			/>
		</span>
	)
}
