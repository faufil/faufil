import type { Bounds } from './offline-zone-geometry'

// Without network, where the view stands against the offline map's zone:
// inside it, across its edge, or off it, and from there which way the zone lies on screen.
// Computed in Web Mercator pixels, so a rotated map is a rotated rectangle and the zone an
// upright one. Pure: called once a map move ends, never per frame.

/** What `onRegionDidChange` reports: the centre as [lon, lat], degrees clockwise. */
export interface MapViewport {
	center: [number, number]
	zoom: number
	bearing: number
}

export interface ScreenSize {
	width: number
	height: number
}

export type ViewPlacement = 'inside' | 'straddling' | 'outside'

interface Point {
	x: number
	y: number
}

// MapLibre's tile size: the world is 512 × 2^zoom pixels wide.
const TILE_PX = 512

function worldSize(zoom: number): number {
	return TILE_PX * 2 ** zoom
}

function project(lon: number, lat: number, zoom: number): Point {
	const size = worldSize(zoom)
	const sin = Math.sin((lat * Math.PI) / 180)
	return {
		x: ((lon + 180) / 360) * size,
		y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size,
	}
}

function unproject({ x, y }: Point, zoom: number): { lat: number; lon: number } {
	const size = worldSize(zoom)
	const n = Math.PI - (2 * Math.PI * y) / size
	return { lon: (x / size) * 360 - 180, lat: (Math.atan(Math.sinh(n)) * 180) / Math.PI }
}

// Screen offsets (y down) turned by the map's bearing into world offsets: with the map
// turned 90°, the top of the screen faces east.
function rotate({ x, y }: Point, degrees: number): Point {
	const rad = (degrees * Math.PI) / 180
	const cos = Math.cos(rad)
	const sin = Math.sin(rad)
	return { x: x * cos - y * sin, y: x * sin + y * cos }
}

function centerOf(viewport: MapViewport): Point {
	return project(viewport.center[0], viewport.center[1], viewport.zoom)
}

function viewCorners(viewport: MapViewport, size: ScreenSize): Point[] {
	const c = centerOf(viewport)
	const w = size.width / 2
	const h = size.height / 2
	return [
		{ x: -w, y: -h },
		{ x: w, y: -h },
		{ x: w, y: h },
		{ x: -w, y: h },
	].map((offset) => {
		const turned = rotate(offset, viewport.bearing)
		return { x: c.x + turned.x, y: c.y + turned.y }
	})
}

interface Box {
	minX: number
	maxX: number
	minY: number
	maxY: number
}

function zoneBox(bounds: Bounds, zoom: number): Box {
	const nw = project(bounds.west, bounds.north, zoom)
	const se = project(bounds.east, bounds.south, zoom)
	return { minX: nw.x, maxX: se.x, minY: nw.y, maxY: se.y }
}

function boxCorners(box: Box): Point[] {
	return [
		{ x: box.minX, y: box.minY },
		{ x: box.maxX, y: box.minY },
		{ x: box.maxX, y: box.maxY },
		{ x: box.minX, y: box.maxY },
	]
}

function inBox(p: Point, box: Box): boolean {
	return p.x >= box.minX && p.x <= box.maxX && p.y >= box.minY && p.y <= box.maxY
}

function span(points: Point[], axis: Point): [number, number] {
	const dots = points.map((p) => p.x * axis.x + p.y * axis.y)
	return [Math.min(...dots), Math.max(...dots)]
}

function edgeNormals(shape: Point[]): Point[] {
	return shape.map((p, i) => {
		const q = shape[(i + 1) % shape.length] as Point
		return { x: q.y - p.y, y: p.x - q.x }
	})
}

// Two convex shapes are apart when one of their edges' normals separates them.
function apart(a: Point[], b: Point[]): boolean {
	return [...edgeNormals(a), ...edgeNormals(b)].some((axis) => {
		const [aMin, aMax] = span(a, axis)
		const [bMin, bMax] = span(b, axis)
		return aMax < bMin || bMax < aMin
	})
}

/** Whether the whole screen shows the zone, part of it, or none of it. */
export function viewPlacement(
	viewport: MapViewport,
	size: ScreenSize,
	bounds: Bounds,
): ViewPlacement {
	const box = zoneBox(bounds, viewport.zoom)
	const corners = viewCorners(viewport, size)
	if (corners.every((corner) => inBox(corner, box))) return 'inside'
	return apart(corners, boxCorners(box)) ? 'outside' : 'straddling'
}

// The point of the zone's outline nearest the centre: on the closest edge from inside,
// the closest point of the zone from outside.
function nearestOnOutline(c: Point, box: Box): Point {
	if (!inBox(c, box)) {
		return {
			x: Math.min(Math.max(c.x, box.minX), box.maxX),
			y: Math.min(Math.max(c.y, box.minY), box.maxY),
		}
	}
	const candidates: Point[] = [
		{ x: box.minX, y: c.y },
		{ x: box.maxX, y: c.y },
		{ x: c.x, y: box.minY },
		{ x: c.x, y: box.maxY },
	]
	const distance = (p: Point) => Math.hypot(p.x - c.x, p.y - c.y)
	return candidates.reduce((best, p) => (distance(p) < distance(best) ? p : best))
}

/** Which way the zone lies from the centre of the screen: 0 is up, clockwise, map turn included. */
export function zoneDirectionDegrees(viewport: MapViewport, bounds: Bounds): number {
	const c = centerOf(viewport)
	const nearest = nearestOnOutline(c, zoneBox(bounds, viewport.zoom))
	const onScreen = rotate({ x: nearest.x - c.x, y: nearest.y - c.y }, -viewport.bearing)
	const degrees = (Math.atan2(onScreen.x, -onScreen.y) * 180) / Math.PI
	return Math.round((degrees + 360) % 360)
}

function onScreen(p: Point, viewport: MapViewport, size: ScreenSize): boolean {
	const c = centerOf(viewport)
	const local = rotate({ x: p.x - c.x, y: p.y - c.y }, -viewport.bearing)
	return Math.abs(local.x) <= size.width / 2 && Math.abs(local.y) <= size.height / 2
}

/** Where « Fin de la carte hors ligne » sits: on the edge nearest the centre, if it's on screen. */
export function edgeLabelPoint(
	viewport: MapViewport,
	size: ScreenSize,
	bounds: Bounds,
): { lat: number; lon: number } | null {
	const c = centerOf(viewport)
	const nearest = nearestOnOutline(c, zoneBox(bounds, viewport.zoom))
	return onScreen(nearest, viewport, size) ? unproject(nearest, viewport.zoom) : null
}
