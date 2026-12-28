// A Moyen without a known position can't receive a Tournée: step 1 of
// « Nouveau routage » greys it and says what to do.
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { useTRPC } from '@/lib/trpc'

import { type MoyenRow, needsPositionHint } from './moyen-rows'

// The Moyens with a known position. Null while loading or failed: no Moyen is then greyed
// for a missing position.
export function useLocatedMoyens(operationId: string) {
	const trpc = useTRPC()
	const { data: positions, isError } = useQuery(
		trpc.position.listCurrent.queryOptions({ operationId }),
	)
	const located =
		positions && !isError ? new Set(positions.map((position) => position.assetId)) : null
	return { positions, located }
}

// The « Tournée actuelle » column.
export function MoyenTourLabel({ row }: { row: MoyenRow }) {
	const { t } = useTranslation()
	const label = row.noPosition
		? t('workspace.routing.distribution.noPosition')
		: row.blocked
			? row.statusLabel
			: row.tourSize === 0
				? t('workspace.routing.distribution.noTour')
				: row.enRouteOnly
					? t('workspace.routing.distribution.oneEnRoute')
					: t('workspace.routing.distribution.tourSize', { count: row.tourSize })
	return <span className="truncate text-muted-foreground">{label}</span>
}

export function PositionHint({
	shown,
	selected,
}: {
	shown: MoyenRow[]
	selected: ReadonlySet<string>
}) {
	const { t } = useTranslation()
	if (!needsPositionHint(shown, selected)) return null
	return <p className="text-muted-foreground">{t('workspace.routing.distribution.positionHint')}</p>
}
