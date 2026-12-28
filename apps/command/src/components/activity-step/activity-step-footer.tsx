import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

// « Retour » and « Créer l'Organisation » under the Activity step. On a phone they
// stay at the bottom of the screen while the list scrolls.
export function ActivityStepFooter({
	onBack,
	isSubmitting,
	className,
}: {
	onBack: () => void
	isSubmitting: boolean
	className?: string
}) {
	const { t } = useTranslation()
	return (
		<div
			className={cn(
				'sticky bottom-0 flex gap-3 border-t border-border bg-card py-4 md:static md:justify-between',
				className,
			)}
		>
			<Button type="button" variant="outline" size="lg" onClick={onBack}>
				{t('activityStep.back')}
			</Button>
			<Button type="submit" size="lg" disabled={isSubmitting} className="flex-1 md:flex-none">
				{t('activityStep.submit')}
			</Button>
		</div>
	)
}
