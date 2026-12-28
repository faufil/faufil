import { History, Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

import { formatReplayAgo } from './replay-ago'

const PILL =
	'pointer-events-auto absolute top-4 left-1/2 z-30 flex -translate-x-1/2 items-center whitespace-nowrap rounded-xl border bg-card text-foreground shadow-md'

// The Rejeu banner, top centre of the map (the Filtres and Calques buttons hid
// the old top-left badge). Neutral in the past, amber being Faufil's warning colour; the
// state is said in words, the colour only backs it up.
export function ReplayPositionBanner({
	isLive,
	selectedTime,
	now,
	isLoadingHistory,
	onGoLive,
}: {
	isLive: boolean
	selectedTime: number
	now: number
	isLoadingHistory: boolean
	// Absent on a phone, whose bar below has its own « Revenir au direct ».
	onGoLive?: () => void
}) {
	const { t, i18n } = useTranslation()

	if (isLive) {
		return (
			<div
				data-testid="replay-banner"
				className={`${PILL} gap-2 px-3.5 py-2.5 font-medium text-sm`}
			>
				<span className="tt-live-pulse size-2 shrink-0 rounded-full bg-primary" />
				{t('workspace.timeTravel.inLive')}
			</div>
		)
	}

	const clock = new Date(selectedTime).toLocaleTimeString(i18n.language, {
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
	})
	return (
		<div data-testid="replay-banner" className={`${PILL} gap-3 py-1.5 pr-1.5 pl-3.5`}>
			{isLoadingHistory ? (
				<Loader2
					className="size-4 shrink-0 animate-spin text-muted-foreground"
					data-testid="replay-loading"
					aria-label={t('workspace.timeTravel.loadingHistory')}
				/>
			) : (
				<History className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
			)}
			<span className="flex flex-col leading-tight">
				<span className="text-[0.7rem] text-muted-foreground">
					{t('workspace.timeTravel.positionAt')}
				</span>
				<span className="font-semibold text-[0.95rem] tabular-nums">
					{clock}{' '}
					<span className="font-normal text-muted-foreground text-xs">
						· {t('workspace.timeTravel.ago', { duration: formatReplayAgo(now - selectedTime) })}
					</span>
				</span>
			</span>
			{onGoLive && (
				<Button size="sm" onClick={onGoLive}>
					{t('workspace.timeTravel.backToLive')}
				</Button>
			)}
		</div>
	)
}
