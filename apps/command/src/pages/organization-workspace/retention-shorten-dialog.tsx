import { Trans, useTranslation } from 'react-i18next'

import { SOLID_DESTRUCTIVE } from '@/components/delete-with-losses-dialog'
import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'

import { formatRetention, isWholeYears } from './retention-durations'

export interface RetentionShortening {
	from: number
	to: number
	operationCount: number
}

const strong = { strong: <strong className="font-semibold" /> }

// A shorter window anonymizes, at the next sweep, the closed Operations
// already outside it. The dialog gives their number before anything is saved.
export function RetentionShortenDialog({
	shortening,
	isPending,
	onKeep,
	onConfirm,
}: {
	shortening: RetentionShortening | null
	isPending: boolean
	onKeep: () => void
	onConfirm: () => void
}) {
	const { t } = useTranslation()
	const format = (days: number) => formatRetention(days, t)
	const key = 'organizations.retention.shorten'

	return (
		<Dialog open={shortening !== null} onOpenChange={(open) => !open && onKeep()}>
			{shortening && (
				<DialogContent>
					<DialogHeader>
						<DialogTitle>
							{isWholeYears(shortening.from) || isWholeYears(shortening.to)
								? t(`${key}.title`, { from: format(shortening.from), to: format(shortening.to) })
								: t(`${key}.titleDays`, { from: shortening.from, to: shortening.to })}
						</DialogTitle>
					</DialogHeader>
					<DialogDescription asChild>
						<div className="flex flex-col gap-3 text-sm text-foreground">
							<p>
								{shortening.operationCount === 0 ? (
									t(`${key}.none`)
								) : (
									<Trans
										i18nKey={`${key}.count`}
										count={shortening.operationCount}
										values={{ duration: format(shortening.to) }}
										components={strong}
									/>
								)}
							</p>
							<p>{t(`${key}.irreversible`)}</p>
						</div>
					</DialogDescription>
					<DialogFooter>
						<Button variant="outline" onClick={onKeep}>
							{t(`${key}.keep`, { duration: format(shortening.from) })}
						</Button>
						<Button className={SOLID_DESTRUCTIVE} disabled={isPending} onClick={onConfirm}>
							{t(`${key}.confirm`, { duration: format(shortening.to) })}
						</Button>
					</DialogFooter>
				</DialogContent>
			)}
		</Dialog>
	)
}
