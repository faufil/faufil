import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

interface QueryStateProps {
	isLoading?: boolean
	isError: boolean
	onRetry: () => void
	isEmpty?: boolean
	loadingLabel?: ReactNode
	errorLabel: ReactNode
	emptyLabel?: ReactNode
}

// The shared loading/error/empty distinction most of the app's ~120
// `useQuery` call sites were missing: every one of them defaulted `data ===
// undefined` to "empty", so a failed request read identically to "there is
// nothing here". A caller only renders this in place of its real content when
// one of the three non-success states applies (`isLoading || isError ||
// isEmpty`) — the success branch stays hand-written at the call site so
// `data` narrows normally there.
export function QueryState({
	isLoading,
	isError,
	onRetry,
	isEmpty,
	loadingLabel,
	errorLabel,
	emptyLabel,
}: QueryStateProps) {
	const { t } = useTranslation()

	if (isLoading) {
		return <p className="text-sm text-muted-foreground">{loadingLabel}</p>
	}

	if (isError) {
		return (
			<div className="flex flex-col items-start gap-2">
				<p className="text-sm text-destructive">{errorLabel}</p>
				<Button variant="outline" size="sm" onClick={onRetry}>
					{t('common.retry')}
				</Button>
			</div>
		)
	}

	if (isEmpty) {
		return <p className="text-sm text-muted-foreground">{emptyLabel}</p>
	}

	return null
}
