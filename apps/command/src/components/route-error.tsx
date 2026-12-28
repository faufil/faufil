import type { ErrorComponentProps } from '@tanstack/react-router'
import { Link, useMatch, useRouter } from '@tanstack/react-router'
import { AlertTriangle } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { getTrpcErrorCode } from '@/lib/query-error-handling'

import { resolveRouteErrorCopy } from './route-error-copy'

// The router had no error component at all, at any level. A route whose
// loader or render threw (a single failed request is enough) fell through to the
// router's internal boundary and left the pane blank: no message, no way back. On
// a flaky connection, the normal condition for this product, that is the
// difference between "the network hiccuped" and "the app is broken".
// A refused access gets its own copy, see route-error-copy.ts.
export function RouteError({ error }: ErrorComponentProps) {
	const { t } = useTranslation()
	const router = useRouter()
	const onOperation = !!useMatch({
		from: '/app-layout/operations/$operationId',
		shouldThrow: false,
	})
	const copy = resolveRouteErrorCopy(getTrpcErrorCode(error), onOperation)

	return (
		<div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
			<AlertTriangle className="size-8 text-muted-foreground" />
			<div className="space-y-1">
				<p className="font-medium text-sm">{t(copy.titleKey)}</p>
				<p className="text-muted-foreground text-xs">{t(copy.bodyKey)}</p>
			</div>
			{/* The underlying message stays visible: when this fires it is usually the
			    only clue anyone gets. */}
			{copy.showDetail && error instanceof Error && error.message && (
				<p className="max-w-md break-words font-mono text-[11px] text-muted-foreground">
					{error.message}
				</p>
			)}
			{copy.action === 'retry' ? (
				// `invalidate()` re-runs the failed loaders in place, keeping every other
				// panel's state, unlike a full reload.
				<Button variant="outline" size="sm" onClick={() => void router.invalidate()}>
					{t('common.retry')}
				</Button>
			) : (
				<Button variant="outline" size="sm" asChild>
					<Link to="/">{t('common.notFoundBackHome')}</Link>
				</Button>
			)}
		</div>
	)
}
