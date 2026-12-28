import { type IconName, knownIcon } from '@faufil/domain'
import type { Map as MapLibreMap, MapStyleImageMissingEvent } from 'maplibre-gl'
import { createElement } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'

import { ICON_COMPONENTS } from '@/components/icon-components'

// The white icon inside a Calque's point, drawn by MapLibre
// from the same icons as the picker. Drawn on demand, synchronously (from the
// icon's SVG shapes onto a canvas), so MapLibre has it the moment it asks.

export const POINT_ICON_PREFIX = 'layer-icon-'
// The icon is drawn on Lucide's 24 grid, at twice the screen resolution.
export const ICON_GRID = 24
const PIXEL_RATIO = 2
// A little thicker than Lucide's 2: the icon is shown small.
const STROKE_WIDTH = 2.5

export function pointIconImageId(name: IconName): string {
	return `${POINT_ICON_PREFIX}${name}`
}

const number = (element: Element, name: string) => Number(element.getAttribute(name) ?? 0)

function pointsPath(element: Element, close: boolean): string {
	const points = (element.getAttribute('points') ?? '').trim().split(/[\s,]+/)
	const pairs: string[] = []
	for (let index = 0; index + 1 < points.length; index += 2) {
		pairs.push(`${points[index]} ${points[index + 1]}`)
	}
	return pairs.length > 0 ? `M ${pairs.join(' L ')}${close ? ' Z' : ''}` : ''
}

function ellipsePath(cx: number, cy: number, rx: number, ry: number): string {
	return `M ${cx - rx} ${cy} a ${rx} ${ry} 0 1 0 ${2 * rx} 0 a ${rx} ${ry} 0 1 0 ${-2 * rx} 0 Z`
}

function rectPath(element: Element): string {
	const [x, y, width, height] = ['x', 'y', 'width', 'height'].map((name) => number(element, name))
	const r = Math.min(number(element, 'rx') || number(element, 'ry'), width / 2, height / 2)
	if (!r) return `M ${x} ${y} h ${width} v ${height} h ${-width} Z`
	return [
		`M ${x + r} ${y} h ${width - 2 * r} a ${r} ${r} 0 0 1 ${r} ${r}`,
		`v ${height - 2 * r} a ${r} ${r} 0 0 1 ${-r} ${r}`,
		`h ${-(width - 2 * r)} a ${r} ${r} 0 0 1 ${-r} ${-r}`,
		`v ${-(height - 2 * r)} a ${r} ${r} 0 0 1 ${r} ${-r} Z`,
	].join(' ')
}

// One SVG shape as path data, the only form a canvas Path2D reads.
export function svgShapePath(element: Element): string {
	switch (element.tagName.toLowerCase()) {
		case 'path':
			return element.getAttribute('d') ?? ''
		case 'circle': {
			const r = number(element, 'r')
			return ellipsePath(number(element, 'cx'), number(element, 'cy'), r, r)
		}
		case 'ellipse':
			return ellipsePath(
				number(element, 'cx'),
				number(element, 'cy'),
				number(element, 'rx'),
				number(element, 'ry'),
			)
		case 'rect':
			return rectPath(element)
		case 'line':
			return `M ${number(element, 'x1')} ${number(element, 'y1')} L ${number(element, 'x2')} ${number(element, 'y2')}`
		case 'polyline':
			return pointsPath(element, false)
		case 'polygon':
			return pointsPath(element, true)
		default:
			return ''
	}
}

export interface IconShape {
	path: string
	filled: boolean
}

// The shapes of an icon, read from the SVG its component renders.
export function iconShapes(name: IconName): IconShape[] {
	const Icon = ICON_COMPONENTS[name]
	if (!Icon) return []
	const host = document.createElement('div')
	const root = createRoot(host)
	flushSync(() => root.render(createElement(Icon)))
	const shapes = [...host.querySelectorAll('svg *')].flatMap((element): IconShape[] => {
		const path = svgShapePath(element)
		const fill = element.getAttribute('fill')
		return path ? [{ path, filled: !!fill && fill !== 'none' }] : []
	})
	root.unmount()
	return shapes
}

function iconImage(name: IconName): ImageData | null {
	const size = ICON_GRID * PIXEL_RATIO
	const canvas = document.createElement('canvas')
	canvas.width = size
	canvas.height = size
	const context = canvas.getContext('2d')
	if (!context) return null
	context.scale(PIXEL_RATIO, PIXEL_RATIO)
	context.strokeStyle = '#ffffff'
	context.fillStyle = '#ffffff'
	context.lineWidth = STROKE_WIDTH
	context.lineCap = 'round'
	context.lineJoin = 'round'
	for (const shape of iconShapes(name)) {
		const path = new Path2D(shape.path)
		if (shape.filled) context.fill(path)
		context.stroke(path)
	}
	return context.getImageData(0, 0, size, size)
}

// A basemap change drops the added images: MapLibre asks again for each one
// it needs, and gets it. A name this build no longer knows is left missing,
// which draws no icon.
export function provideIconImagesOnDemand(map: MapLibreMap): () => void {
	const onMissing = (event: MapStyleImageMissingEvent) => {
		if (!event.id.startsWith(POINT_ICON_PREFIX) || map.hasImage(event.id)) return
		const name = knownIcon(event.id.slice(POINT_ICON_PREFIX.length))
		const image = name ? iconImage(name) : null
		if (image) map.addImage(event.id, image, { pixelRatio: PIXEL_RATIO })
	}
	map.on('styleimagemissing', onMissing)
	return () => {
		map.off('styleimagemissing', onMissing)
	}
}
