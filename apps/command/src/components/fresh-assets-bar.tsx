import { FRESH_ASSETS_HEALTHY_RATIO } from '@faufil/domain'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

// « 14 sur 16 » with a bar, green from half of the Moyens fresh, « aucun » without any Moyen.
// A screen reader hears the whole sentence once, from the meter.
export function FreshAssetsBar({
	fresh,
	total,
	className,
}: {
	fresh: number
	total: number
	className?: string
}) {
	const { t } = useTranslation()
	if (total === 0) {
		return <span className={className}>{t('instanceAdmin.freshAssets.none')}</span>
	}
	const ratio = Math.min(1, fresh / total)
	return (
		<span
			role="meter"
			aria-valuemin={0}
			aria-valuemax={total}
			aria-valuenow={fresh}
			aria-label={t('instanceAdmin.freshAssets.label', { fresh, total })}
			className={cn('flex items-center gap-3', className)}
			data-testid="fresh-assets-bar"
		>
			<span aria-hidden className="h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-muted">
				<span
					className={cn(
						'block h-full rounded-full',
						ratio >= FRESH_ASSETS_HEALTHY_RATIO ? 'bg-primary' : 'bg-warning',
					)}
					style={{ width: `${ratio * 100}%` }}
				/>
			</span>
			<span aria-hidden className="whitespace-nowrap tabular-nums">
				{t('instanceAdmin.freshAssets.ratio', { fresh, total })}
			</span>
		</span>
	)
}
