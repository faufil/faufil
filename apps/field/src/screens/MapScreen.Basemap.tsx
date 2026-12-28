import { Map as MapLibreMap } from '@maplibre/maplibre-react-native'
import type { ComponentProps } from 'react'

type Props = ComponentProps<typeof MapLibreMap> & { ready: boolean }

// The map mounts once the basemap chosen on this device is read. On Android, a
// basemap switch while the map loads its first one dropped every layer of the app
// (patches/@maplibre__maplibre-react-native@11.3.6.patch fixes the library itself).
export function BasemapMap({ ready, ...props }: Props) {
	return ready ? <MapLibreMap {...props} /> : null
}
