import { useQuery } from '@tanstack/react-query'
import { type ReactNode, useMemo } from 'react'

import { useTRPC } from '@/lib/trpc'

import { AssetLooksProvider } from './asset-look'
import type { AssetRow } from './dialogs'
import { type MessageLocationActions, MessageLocationContext } from './message-location-context'
import type { AssetPositionRow } from './messages-row-types'
import type { MessagesPanelProps } from './use-messages-panel'

// What a Message's place card and mentions need, from the Messages panel's props
// (their map callbacks already open the map when it is folded or on another screen).
export function useLocationActions(
	props: Pick<
		MessagesPanelProps,
		'operationId' | 'assets' | 'onCenterOnAsset' | 'onShowPointOnMap'
	>,
	positionByAssetId: ReadonlyMap<string, AssetPositionRow>,
): MessageLocationActions {
	const trpc = useTRPC()
	const { data: pois } = useQuery(trpc.poi.list.queryOptions({ operationId: props.operationId }))
	const { assets, onCenterOnAsset, onShowPointOnMap } = props
	const assetIds = useMemo(() => new Set(assets.map((asset) => asset.id)), [assets])
	return {
		pois,
		assetIds,
		positionByAssetId,
		centerOnAsset: onCenterOnAsset,
		showLocation: onShowPointOnMap
			? ({ lat, lon, marker }) => onShowPointOnMap(null, { lat, lon }, marker)
			: undefined,
	}
}

// The Messages panel's providers, desktop and phone: how Moyens are drawn, and the locations.
export function MessagesProviders({
	operationId,
	assets,
	locations,
	children,
}: {
	operationId: string
	assets: AssetRow[]
	locations: MessageLocationActions
	children: ReactNode
}) {
	return (
		<AssetLooksProvider operationId={operationId} assets={assets}>
			<MessageLocationContext.Provider value={locations}>
				{children}
			</MessageLocationContext.Provider>
		</AssetLooksProvider>
	)
}
