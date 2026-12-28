import { useEffect } from 'react'
import { useMap } from 'react-map-gl/maplibre'

export const ARROW_IMAGE = 'routing-arrow'

// A white triangle pointing along the line, tinted per Tournée (SDF). Drawn here rather
// than taken from the basemap sprite, which the raster styles don't have.
function arrowImage(): ImageData | null {
	const size = 32
	const canvas = document.createElement('canvas')
	canvas.width = size
	canvas.height = size
	const context = canvas.getContext('2d')
	if (!context) return null
	context.fillStyle = '#ffffff'
	context.beginPath()
	context.moveTo(8, 6)
	context.lineTo(26, 16)
	context.lineTo(8, 26)
	context.closePath()
	context.fill()
	return context.getImageData(0, 0, size, size)
}

// Registers the arrow on demand. `styleimagemissing` also covers a basemap switch, which
// drops every added image.
export function useRoutingArrowImage() {
	const { current: map } = useMap()
	useEffect(() => {
		const gl = map?.getMap()
		if (!gl) return
		const onMissing = (event: { id: string }) => {
			if (event.id !== ARROW_IMAGE || gl.hasImage(ARROW_IMAGE)) return
			const image = arrowImage()
			if (image) gl.addImage(ARROW_IMAGE, image, { sdf: true })
		}
		gl.on('styleimagemissing', onMissing)
		return () => {
			gl.off('styleimagemissing', onMissing)
		}
	}, [map])
}
