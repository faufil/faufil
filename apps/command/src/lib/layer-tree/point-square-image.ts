import type { Map as MapLibreMap, MapStyleImageMissingEvent } from 'maplibre-gl'

// The square of an Objet ponctuel, drawn by MapLibre rather than as a
// DOM Marker so that 2 000 points, their labels and later their size and icon
// stay fluid. A signed-distance image: `icon-color` tints it per Objet and
// `icon-halo-*` draws the white edge (and the ring of the selected one).
export const POINT_SQUARE_IMAGE = 'layer-object-square'

const HALF_SIDE = 5 // the colored square is 10 px, as the former Marker
const CORNER_RADIUS = 1
// MapLibre reads an SDF image as alpha = 0.75 at the edge, minus 1/8 per pixel
// outward (same encoding as its glyphs), so a halo can reach 6 px.
const SDF_RADIUS = 8
const BUFFER = 8
const SIZE = 2 * (HALF_SIDE + BUFFER)

function roundedSquareDistance(x: number, y: number): number {
	const center = SIZE / 2
	const qx = Math.abs(x - center) - (HALF_SIDE - CORNER_RADIUS)
	const qy = Math.abs(y - center) - (HALF_SIDE - CORNER_RADIUS)
	const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0))
	return outside + Math.min(Math.max(qx, qy), 0) - CORNER_RADIUS
}

export function pointSquareImage(): { width: number; height: number; data: Uint8Array } {
	const data = new Uint8Array(SIZE * SIZE * 4)
	for (let y = 0; y < SIZE; y++) {
		for (let x = 0; x < SIZE; x++) {
			const distance = roundedSquareDistance(x + 0.5, y + 0.5)
			const alpha = Math.round(255 * Math.min(1, Math.max(0, 0.75 - distance / SDF_RADIUS)))
			const offset = (y * SIZE + x) * 4
			data[offset] = 255
			data[offset + 1] = 255
			data[offset + 2] = 255
			data[offset + 3] = alpha
		}
	}
	return { width: SIZE, height: SIZE, data }
}

// A basemap change replaces the style and drops added images: MapLibre then
// asks for the missing one, which is added again.
export function provideImageOnDemand(map: MapLibreMap): () => void {
	const add = () => {
		if (!map.hasImage(POINT_SQUARE_IMAGE)) {
			map.addImage(POINT_SQUARE_IMAGE, pointSquareImage(), { sdf: true })
		}
	}
	const onMissing = (event: MapStyleImageMissingEvent) => {
		if (event.id === POINT_SQUARE_IMAGE) add()
	}
	map.on('styleimagemissing', onMissing)
	if (map.isStyleLoaded()) add()
	return () => {
		map.off('styleimagemissing', onMissing)
	}
}
