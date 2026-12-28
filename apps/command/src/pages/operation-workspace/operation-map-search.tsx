import type { ComponentProps } from 'react'

import { MapSearchBar } from './map-search-bar'
import { MapSearchPlacement } from './map-search-placement'
import { PhoneMapSearch } from './phone/phone-map-search'

// The map's search: a button on a desktop map, full screen on a phone.
export function OperationMapSearch({
	phone,
	besideMeasure,
	...props
}: ComponentProps<typeof MapSearchBar> & { phone: boolean; besideMeasure: boolean }) {
	if (phone) return <PhoneMapSearch {...props} />
	return (
		<MapSearchPlacement besideMeasure={besideMeasure}>
			{(fold) => <MapSearchBar {...props} onDone={fold} />}
		</MapSearchPlacement>
	)
}
