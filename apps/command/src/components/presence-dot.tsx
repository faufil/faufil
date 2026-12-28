import { useTranslation } from 'react-i18next'

import { type PresenceTier, presenceLabel } from '@/lib/presence'
import { cn } from '@/lib/utils'

const TIER_CLASSES: Record<PresenceTier, string> = {
	fresh: 'bg-green-500',
	stale: 'bg-amber-500',
	unknown: 'bg-gray-400',
}

interface PresenceDotProps {
	tier: PresenceTier
	lastCapturedAt?: Date | string | null
	className?: string
}

export function PresenceDot({ tier, lastCapturedAt, className }: PresenceDotProps) {
	const { t } = useTranslation()

	// Same wording now also shown as visible text next to a Moyen's name;
	// shared via presenceLabel so the two never drift.
	const label = presenceLabel(t, tier, lastCapturedAt)

	return (
		<span
			title={label}
			aria-label={label}
			className={cn('inline-block size-2 shrink-0 rounded-full', TIER_CLASSES[tier], className)}
		/>
	)
}
