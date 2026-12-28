import { formatAge } from '@faufil/i18n'
import { Footprints, TriangleAlert, WifiOff } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { MoyenAlarm } from '@/lib/moyen-alarm'
import { soloChip } from '@/lib/moyen-secondary-line'
import { cn } from '@/lib/utils'

import type { SoloOutingRow } from './alert-presentation'
import { CHIP_TONE_CLASS } from './secondary-tone-class'
import { clock, seconds, soloOutingTitle } from './solo-outing-tip'

export { TONE_CLASS } from './secondary-tone-class'

// An alarm tints the whole card: a flat, no border (the SOS-solid
// exception is the pill, not the card), and the card is never dimmed.
export const ALARM_CARD_CLASS =
	'bg-red-100 dark:bg-[color-mix(in_oklab,var(--red-500)_15%,var(--card))]'

// The chip and the pill are keyboard-reachable and their tooltip opens on
// focus; a click on either must not select the row.
function TipChip({
	children,
	tip,
	className,
	...rest
}: {
	children: ReactNode
	tip: string
	className: string
	'data-testid': string
	'data-state'?: string
}) {
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<button
					type="button"
					aria-label={tip}
					className={className}
					onClick={(event) => event.stopPropagation()}
					{...rest}
				>
					{children}
				</button>
			</TooltipTrigger>
			<TooltipContent className="max-w-64">{tip}</TooltipContent>
		</Tooltip>
	)
}

// The Sortie en solo chip, short: a glyph and the one number
// that matters; the sentence is in the tooltip.
export function SoloOutingChip({ outing, now }: { outing: SoloOutingRow; now: number }) {
	const { t, i18n } = useTranslation()
	const chip = soloChip(outing, false, now)
	const label =
		chip.state === 'ok'
			? formatAge(t, seconds(chip.remainingMs))
			: chip.state === 'noNetwork'
				? clock(chip.until, i18n.language)
				: t('workspace.soloOuting.chipLate', { age: formatAge(t, seconds(chip.overdueMs)) })
	const tip = soloOutingTitle(t, outing, chip, i18n.language)
	const Icon = chip.state === 'noNetwork' ? WifiOff : Footprints
	return (
		<TipChip
			data-testid="solo-outing-chip"
			data-state={chip.state}
			tip={tip}
			className={cn(
				'flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded px-1 text-[10px]',
				CHIP_TONE_CLASS[chip.tone],
			)}
		>
			<Icon className="size-3 shrink-0" aria-hidden />
			{label}
		</TipChip>
	)
}

// The one alarm of a Moyen: a solid red pill, an icon and words, the
// time counted from the opening of the Alerte. It replaces the Sortie en solo chip.
export function AlarmPill({
	alarm,
	outing,
	lastCapturedAt,
	now,
}: {
	alarm: MoyenAlarm
	outing: SoloOutingRow | undefined
	lastCapturedAt: Date | undefined
	now: number
}) {
	const { t, i18n } = useTranslation()
	const since = formatAge(t, seconds(now - alarm.openedAt.getTime()))
	const lastPosition = lastCapturedAt
		? t('workspace.moyenLine.alarm.lastPosition', {
				age: formatAge(t, seconds(now - lastCapturedAt.getTime())),
			})
		: t('workspace.alerts.noPosition')
	const expected = alarm.cause === 'check_in_missed' && outing ? outing.nextCheckInDueAt : null
	const sentence = expected
		? t('workspace.moyenLine.alarm.check_in_missed_due', {
				time: clock(new Date(expected), i18n.language),
				age: since,
			})
		: t(`workspace.moyenLine.alarm.${alarm.cause}_tip`, { age: since })
	return (
		<TipChip
			data-testid="moyen-alarm"
			data-cause={alarm.cause}
			tip={`${sentence} ${lastPosition}`}
			className="flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full bg-red-700 px-1.5 py-0.5 font-medium text-[10px] text-white"
		>
			<TriangleAlert className="size-3 shrink-0" aria-hidden />
			{t(`workspace.moyenLine.alarm.${alarm.cause}`, { age: since })}
		</TipChip>
	)
}
