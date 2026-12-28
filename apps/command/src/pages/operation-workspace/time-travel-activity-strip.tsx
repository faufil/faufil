import { useTranslation } from 'react-i18next'

import type { ActivityBin } from '@/lib/replay-activity'
import { cn } from '@/lib/utils'

const EMPTY_BAR_PX = 2
const MIN_BAR_PX = 6
const MAX_BAR_PX = 28
// Up to this many Moyens a bar grows by a fixed step; past it the tallest bar fills
// the strip and the others scale to it.
const FIXED_SCALE_UP_TO = 3

function barHeight(moving: number, maxMoving: number): number {
	if (moving === 0) return EMPTY_BAR_PX
	const scale = Math.max(FIXED_SCALE_UP_TO, maxMoving)
	return MIN_BAR_PX + ((MAX_BAR_PX - MIN_BAR_PX) * moving) / scale
}

function barClass(bin: ActivityBin, at: number): string {
	const past = bin.end <= at
	if (bin.moving === 0) return past ? 'bg-muted-foreground/40' : 'bg-border'
	return past ? 'bg-primary' : 'bg-primary/35'
}

// One bar per slice of the Operation, as tall as the Moyens moving in it: the
// operator sees where something happened and drags straight there. Laid out with the
// same 8px inset as the slider's thumb (index.css `.tt-slider`) so a bar sits exactly
// above the instants it counts. `mb-2` keeps it clear of the slider's 20px input laid
// over the track, so every bar, even a 2px one, gets its tooltip on hover. Decorative
// for assistive tech: the count at T is read out next to the clock.
export function TimeTravelActivityStrip({
	bins,
	selectedTime,
}: {
	bins: ReadonlyArray<ActivityBin>
	selectedTime: number
}) {
	const { t, i18n } = useTranslation()
	const maxMoving = bins.reduce((max, bin) => Math.max(max, bin.moving), 0)
	return (
		<div
			className="mb-2 flex h-[30px] items-end gap-px px-2"
			data-testid="replay-activity-strip"
			aria-hidden="true"
		>
			{bins.map((bin) => {
				const time = new Date(bin.start).toLocaleTimeString(i18n.language, {
					hour: '2-digit',
					minute: '2-digit',
				})
				return (
					<div
						key={bin.start}
						title={
							bin.moving === 0
								? t('workspace.timeTravel.activityBinNone', { time })
								: t('workspace.timeTravel.activityBin', { time, count: bin.moving })
						}
						className={cn('min-w-0 flex-1 rounded-t-[2px]', barClass(bin, selectedTime))}
						style={{ height: barHeight(bin.moving, maxMoving) }}
					/>
				)
			})}
		</div>
	)
}
