import type { ImageCorners } from '@faufil/domain'

// Placing an Image calée by hand. The image stays a
// rectangle with its own ratio, moved, scaled and turned in Web Mercator (the
// map's own plane, unit square, y pointing south), so what the user sees on the
// map is exactly what the four saved corners describe.

export type Point = [number, number]

export interface ImagePlacement {
	center: Point
	width: number
	height: number
	// Radians, clockwise on screen.
	angle: number
}

// Never smaller than this share of the original size when a corner is pulled.
const MIN_SCALE = 0.05
// How far above the top edge the rotation handle sits, as a share of the height.
const HANDLE_OFFSET = 0.15
// Share of the view the image covers when it first appears.
const INITIAL_SHARE = 0.6

export function toMercator([lon, lat]: Point): Point {
	const phi = (lat * Math.PI) / 180
	return [(lon + 180) / 360, (1 - Math.log(Math.tan(Math.PI / 4 + phi / 2)) / Math.PI) / 2]
}

export function fromMercator([x, y]: Point): Point {
	const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI
	return [x * 360 - 180, lat]
}

function rotate([x, y]: Point, angle: number): Point {
	const cos = Math.cos(angle)
	const sin = Math.sin(angle)
	return [x * cos - y * sin, x * sin + y * cos]
}

function add(a: Point, b: Point): Point {
	return [a[0] + b[0], a[1] + b[1]]
}

function sub(a: Point, b: Point): Point {
	return [a[0] - b[0], a[1] - b[1]]
}

// Offsets from the centre, in the image's own frame: TL, TR, BR, BL.
function localCorners({ width, height }: ImagePlacement): Point[] {
	const w = width / 2
	const h = height / 2
	return [
		[-w, -h],
		[w, -h],
		[w, h],
		[-w, h],
	]
}

function mercatorCorners(placement: ImagePlacement): Point[] {
	return localCorners(placement).map((offset) =>
		add(placement.center, rotate(offset, placement.angle)),
	)
}

// WGS84, in the order MapLibre's `image` source and the server expect.
export function placementCorners(placement: ImagePlacement): ImageCorners {
	const [a, b, c, d] = mercatorCorners(placement).map(fromMercator) as [Point, Point, Point, Point]
	return [a, b, c, d]
}

export function placementFromCorners(corners: readonly Point[]): ImagePlacement {
	const [tl, tr, br, bl] = corners.map(toMercator) as [Point, Point, Point, Point]
	const top = sub(tr, tl)
	const side = sub(bl, tl)
	return {
		center: [(tl[0] + tr[0] + br[0] + bl[0]) / 4, (tl[1] + tr[1] + br[1] + bl[1]) / 4],
		width: Math.hypot(top[0], top[1]),
		height: Math.hypot(side[0], side[1]),
		angle: Math.atan2(top[1], top[0]),
	}
}

// Centred in the view, upright, covering most of it with the image's ratio.
export function initialPlacement(
	view: { center: Point; width: number; height: number },
	imageWidth: number,
	imageHeight: number,
): ImagePlacement {
	const ratio = imageHeight / imageWidth
	const width = Math.min(view.width * INITIAL_SHARE, (view.height * INITIAL_SHARE) / ratio)
	return { center: view.center, width, height: width * ratio, angle: 0 }
}

export function translatePlacement(placement: ImagePlacement, delta: Point): ImagePlacement {
	return { ...placement, center: add(placement.center, delta) }
}

// Pulling corner `index` (0 TL … 3 BL) towards `pointer`: the opposite corner
// stays put, the ratio and the angle are kept.
export function scaleFromCorner(
	placement: ImagePlacement,
	index: number,
	pointer: Point,
): ImagePlacement {
	const corners = mercatorCorners(placement)
	const dragged = corners[index] as Point
	const anchor = corners[(index + 2) % 4] as Point
	const diagonal = sub(dragged, anchor)
	const length = Math.hypot(diagonal[0], diagonal[1])
	const unit: Point = [diagonal[0] / length, diagonal[1] / length]
	const toPointer = sub(pointer, anchor)
	const projected = Math.max(length * MIN_SCALE, toPointer[0] * unit[0] + toPointer[1] * unit[1])
	const scale = projected / length
	return {
		...placement,
		width: placement.width * scale,
		height: placement.height * scale,
		center: add(anchor, [(unit[0] * projected) / 2, (unit[1] * projected) / 2]),
	}
}

// The round handle above the middle of the top edge, in WGS84.
export function rotationHandle(placement: ImagePlacement): Point {
	const offset = rotate([0, -placement.height * (0.5 + HANDLE_OFFSET)], placement.angle)
	return fromMercator(add(placement.center, offset))
}

// Turns the image so that its handle points at `pointer`.
export function rotateTowards(placement: ImagePlacement, pointer: Point): ImagePlacement {
	const [dx, dy] = sub(pointer, placement.center)
	if (dx === 0 && dy === 0) return placement
	return { ...placement, angle: Math.atan2(dy, dx) + Math.PI / 2 }
}

export function containsPoint(placement: ImagePlacement, point: Point): boolean {
	const [x, y] = rotate(sub(point, placement.center), -placement.angle)
	return Math.abs(x) <= placement.width / 2 && Math.abs(y) <= placement.height / 2
}
