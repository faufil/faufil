import type { ComponentPropsWithRef } from 'react'
import { Map as MapLibreMap } from 'react-map-gl/maplibre'

import { useMapUiLocale } from '@/lib/map-ui-locale'

// Every map of the app, with MapLibre's own labels (map, markers, controls) in the
// app's language instead of its English defaults.
export function LocalizedMap(props: ComponentPropsWithRef<typeof MapLibreMap>) {
	const locale = useMapUiLocale()
	return <MapLibreMap locale={locale} {...props} />
}
