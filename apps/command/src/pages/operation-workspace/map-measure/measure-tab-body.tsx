import { AccessAreaTab } from './access-area-tab'
import { BetweenAssetsTab } from './between-assets-tab'
import { DistanceTab } from './distance-tab'
import type { MeasureView } from './measure-tab'

// The open tab of the « Mesurer » panel. Without the map's Moyens, Distance only.
export function MeasureTabBody({ measure }: { measure: MeasureView }) {
	const { tab, between, access, table } = measure
	if (tab === 'access' && access) return <AccessAreaTab areas={access} />
	if (tab === 'between' && between) {
		return <BetweenAssetsTab between={between} onOpenTable={table?.openTable} />
	}
	return <DistanceTab measure={measure} />
}
