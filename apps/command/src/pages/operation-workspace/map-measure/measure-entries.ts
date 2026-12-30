import type { AssetTypeRow } from '@/components/type-dialogs'
import { useEffect, useMemo, useState } from 'react'

import type { AssetRow } from '../operation-map-types'
import { canHaveArea } from './access-area-model'
import type { BetweenAsset } from './between-assets-model'
import type { MeasurePoint } from './measure-model'
import type { MeasureTab } from './measure-tab'
import type { MeasureTarget } from './toward-target-model'
import type { AccessAreas } from './use-access-areas'
import type { BetweenAssets } from './use-between-assets'
import type { MapMeasure } from './use-map-measure'

// « Entre moyens » opened from the selection bar: only these Moyens, taken at the click.
export type AssetScope = { ids: ReadonlySet<string>; clear: () => void }

export function inScope(assets: BetweenAsset[], scope: AssetScope | null): BetweenAsset[] {
	return scope ? assets.filter((asset) => scope.ids.has(asset.id)) : assets
}

// The ways into « Mesurer » from a right-click menu or the selection bar. Each opens the
// panel on the right tab, in the state the click asked for.
export type MeasureEntries = {
	available: boolean
	// « Mesurer depuis ici »: Distance, this point placed first.
	measureFrom: (point: MeasurePoint) => void
	// « Voir qui est le plus proche »: « Entre moyens » in travel time, toward this target.
	nearestTo: (target: Exclude<MeasureTarget, { kind: 'all' }>) => void
	// « Voir la zone d'accès », « Zone d'accès »: these Moyens ticked.
	accessOf: (assetIds: string[], fromMenu?: boolean) => void
	// « Mesurer » of the selection bar: « Entre moyens » among these Moyens.
	betweenAmong: (assetIds: string[]) => void
	// A drone or a boat has no access zone.
	hasArea: (assetId: string) => boolean
}

const MENU_MINUTES = [15] as const

export function useMeasureEntries(input: {
	measure: MapMeasure
	setTab: (tab: MeasureTab) => void
	between: BetweenAssets
	access: AccessAreas
	setScope: (ids: ReadonlySet<string> | null) => void
	assets: AssetRow[]
	assetTypes: AssetTypeRow[]
}): MeasureEntries {
	const { measure, setTab, between, access, setScope, assets, assetTypes } = input
	const open = (tab: MeasureTab, scope: ReadonlySet<string> | null = null) => {
		setScope(scope)
		setTab(tab)
	}
	const profiles = useMemo(() => {
		const byType = new Map(assetTypes.map((type) => [type.id, type.profile]))
		return new Map(assets.map((asset) => [asset.id, byType.get(asset.assetTypeId)]))
	}, [assets, assetTypes])
	return {
		available: measure.available,
		measureFrom: (point) => {
			open('distance')
			measure.start([point])
		},
		nearestTo: (target) => {
			open('between')
			between.setMode('travel')
			between.toward.setTarget(target)
			measure.start()
		},
		accessOf: (assetIds, fromMenu) => {
			open('access')
			access.checkOnly(assetIds, fromMenu ? [...MENU_MINUTES] : undefined)
			measure.start()
		},
		betweenAmong: (assetIds) => {
			open('between', new Set(assetIds))
			between.toward.setTarget({ kind: 'all' })
			measure.start()
		},
		hasArea: (assetId) => canHaveArea({ profile: profiles.get(assetId) }),
	}
}

// The open tab, and the scope of « Entre moyens », dropped when the panel closes.
export function useMeasureTab(active: boolean) {
	const [tab, setTab] = useState<MeasureTab>('distance')
	const [ids, setScope] = useState<ReadonlySet<string> | null>(null)
	useEffect(() => {
		if (!active) setScope(null)
	}, [active])
	const scope = useMemo(() => (ids ? { ids, clear: () => setScope(null) } : null), [ids])
	return { tab, setTab, scope, setScope }
}
