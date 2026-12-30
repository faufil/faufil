import dark from '@/assets/basemaps/dark.jpg'
import hot from '@/assets/basemaps/hot.jpg'
import ignOrtho from '@/assets/basemaps/ign-ortho.jpg'
import ignPlan from '@/assets/basemaps/ign-plan.jpg'
import positron from '@/assets/basemaps/positron.jpg'
import satellite from '@/assets/basemaps/satellite.jpg'
import streets from '@/assets/basemaps/streets.jpg'
import topo from '@/assets/basemaps/topo.jpg'

import type { MapStyleId } from './map-styles'

// One picture per basemap for the « Affichage de la carte » panel, the same files as the
// App Terrain's (Lyon, real tiles of each source), served with the app so they show without
// network.
const THUMBNAILS: Record<MapStyleId, string> = {
	streets,
	positron,
	dark,
	satellite,
	topo,
	'ign-plan': ignPlan,
	'ign-ortho': ignOrtho,
	hot,
}

export function basemapThumbnail(styleId: MapStyleId): string {
	return THUMBNAILS[styleId]
}
