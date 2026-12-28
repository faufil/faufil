// The shared shell every public-view "nothing to show, here's
// why" screen renders into: the pre-exchange failure screens
// (public-operation-page.tsx) and the post-exchange "Operation not found"
// screen (public-operation-workspace.tsx). Its own file so neither of those
// two has to import from the other just for this.
import { useTranslation } from 'react-i18next'

import { FaufilLogo } from '@/components/faufil-logo'
import { Button } from '@/components/ui/button'

export function PublicOperationScreen({ children }: { children: React.ReactNode }) {
	return (
		<div className="flex h-screen flex-col items-center justify-center gap-4 bg-background p-6 text-center">
			<FaufilLogo className="h-10" />
			{children}
		</div>
	)
}

// The title/body/optional-retry-button block every failure screen
// above renders, pulled out once both callers needed a third variant
// (network-error retry) of the same shape.
export function PublicOperationErrorScreen({
	titleKey,
	bodyKey,
	onRetry,
}: {
	titleKey: string
	bodyKey: string
	onRetry?: () => void
}) {
	const { t } = useTranslation()
	return (
		<PublicOperationScreen>
			<div className="space-y-1">
				<p className="font-medium text-sm">{t(titleKey)}</p>
				<p className="text-muted-foreground text-xs">{t(bodyKey)}</p>
			</div>
			{onRetry && (
				<Button variant="outline" size="sm" onClick={onRetry}>
					{t('common.retry')}
				</Button>
			)}
		</PublicOperationScreen>
	)
}
