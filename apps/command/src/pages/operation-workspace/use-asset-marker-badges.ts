import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import {
	type AssetMarkerBadges,
	MARKER_BADGE_PAD_PX,
	assetMarkerBadges,
	hasMarkerBadge,
	unreadByAsset,
} from '@/lib/asset-marker-badges'
import { alarmsByAsset } from '@/lib/moyen-alarm'
import { useTRPC } from '@/lib/trpc'

import { useNow } from './asset-row-secondary-line'
import type { AssetRow, AssetStatusRow, LivePosition } from './operation-map-types'
import { useWorkspaceCanRespondToAlerts } from './use-can-respond-to-alerts'

const SOLO_OUTINGS_REFRESH_MS = 30_000

// What each Moyen's map marker carries: unread messages, position age, Sortie en
// solo or open Alerte (a Responsable d'alerte's too), plus the Moyens in alarm.
// It shares the queries and keys of the Équipes panel and the Messages tab, so the
// map adds no request of its own. No messages badge without the fil.
export function useAssetMarkerBadges({
	operationId,
	canManage,
	assets,
	statusById,
	positions,
	replay,
}: {
	operationId: string
	canManage: boolean
	assets: readonly AssetRow[]
	statusById: ReadonlyMap<string, AssetStatusRow>
	positions: Readonly<Record<string, LivePosition | undefined>>
	replay: boolean
}) {
	const trpc = useTRPC()
	const now = useNow()
	// 'ascending' like the Messages panel: same cache entry, and opening the fil
	// there clears the badge here.
	const { data: threads } = useQuery(
		trpc.message.threads.queryOptions({ operationId, unreadScope: 'ascending' }),
	)
	const { data: outings } = useQuery({
		...trpc.soloOuting.listActive.queryOptions({ operationId }),
		enabled: canManage,
		refetchInterval: SOLO_OUTINGS_REFRESH_MS,
	})
	const { data: alerts } = useQuery({
		...trpc.alert.listForOperation.queryOptions({ operationId }),
		enabled: useWorkspaceCanRespondToAlerts(operationId) && !replay,
	})

	return useMemo(() => {
		const unread = unreadByAsset(threads ?? [])
		const outingByAsset = new Map((outings ?? []).map((outing) => [outing.assetId, outing]))
		const alarms = alarmsByAsset(alerts ?? [])
		const badgesByAsset = new Map<string, AssetMarkerBadges>()
		const assetPadById = new Map<string, number>()
		for (const asset of assets) {
			const lastCapturedAt = positions[asset.id]?.lastCapturedAt
			const badges = assetMarkerBadges({
				statusCode: statusById.get(asset.statusId)?.code,
				lastCapturedAt: lastCapturedAt ? new Date(lastCapturedAt) : undefined,
				unread: unread.get(asset.id) ?? 0,
				soloOuting: outingByAsset.get(asset.id),
				alarm: alarms.get(asset.id)?.cause ?? null,
				now,
				replay,
			})
			if (!hasMarkerBadge(badges)) continue
			badgesByAsset.set(asset.id, badges)
			assetPadById.set(asset.id, MARKER_BADGE_PAD_PX)
		}
		return { badgesByAsset, assetPadById, alarmedAssetIds: new Set(alarms.keys()) }
	}, [threads, outings, alerts, assets, statusById, positions, now, replay])
}
