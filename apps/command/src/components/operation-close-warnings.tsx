import { useQuery } from '@tanstack/react-query'
import { TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { type RouterOutputs, useTRPC } from '@/lib/trpc'

export type CloseWarnings = RouterOutputs['operation']['closeWarnings']

// Read only while the closure window is open, so its names are fresh.
export function useOperationCloseWarnings(
	operationId: string,
	closing: boolean,
): CloseWarnings | null {
	const trpc = useTRPC()
	const { data } = useQuery({
		...trpc.operation.closeWarnings.queryOptions({ id: operationId }),
		enabled: closing,
		staleTime: 0,
	})
	return closing ? (data ?? null) : null
}

// The Moyens in a Sortie en solo and the Alertes still open, named before the Admin
// confirms. The closure ends the Sorties; it stays possible either way.
export function OperationCloseWarnings({ warnings }: { warnings: CloseWarnings }) {
	const { t } = useTranslation()
	const outings = warnings.soloOutings.map((row) => row.assetName)
	const alerts = warnings.alerts.map(
		(row) => `${t(`workspace.alerts.cause.${row.cause}`)} (${row.assetName})`,
	)
	if (outings.length === 0 && alerts.length === 0) return null
	return (
		<ul
			className="flex flex-col gap-1 rounded-md bg-warning/10 p-3 text-sm"
			data-testid="operation-close-warnings"
		>
			{outings.length > 0 && (
				<Warning
					text={t('operations.closeWarnings.soloOutings', {
						count: outings.length,
						names: outings.join(', '),
					})}
				/>
			)}
			{alerts.length > 0 && (
				<Warning
					text={t('operations.closeWarnings.alerts', {
						count: alerts.length,
						list: alerts.join(', '),
					})}
				/>
			)}
		</ul>
	)
}

function Warning({ text }: { text: string }) {
	return (
		<li className="flex items-start gap-2">
			<TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
			<span>{text}</span>
		</li>
	)
}
