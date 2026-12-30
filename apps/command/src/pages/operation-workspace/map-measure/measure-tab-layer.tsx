import { AccessAreaLayer } from './access-area-layer'
import type { MeasureView } from './measure-tab'
import { BetweenTabLayer } from './toward-target-layer'

/** Must be a child of <MapLibreMap>. What « Entre moyens » or « Zone d'accès » draws. */
export function MeasureTabLayer({ measure, phone }: { measure: MeasureView; phone: boolean }) {
	const { tab, between, access } = measure
	if (tab === 'access' && access) return <AccessAreaLayer areas={access} />
	if (tab === 'between' && between) return <BetweenTabLayer between={between} thin={!phone} />
	return null
}
