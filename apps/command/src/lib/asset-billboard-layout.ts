// The Moyen's panel in 3D: a ring on the ground at the exact position, a vertical
// stem, and a label (Type icon, then the name) on top of it. Moyens are no longer fanned
// out in 3D: a label that would hit another rises one step (a longer stem) until it finds
// room, and after BILLBOARD_MAX_STEPS shrinks to its icon. Pure functions, screen pixels,
// no React or MapLibre, next to asset-label-layout.ts (the 2D names).

import type { LabelObstacle } from './asset-label-layout'
import { type MarkerCluster, SPIDERFY_CIRCLE_MAX } from './asset-spiderfy'
import { parseMarkerRefKey } from './marker-ref-key'

/** Ring on the ground: its box is an obstacle for every other label. */
export const BILLBOARD_RING_PX = 20
/** Label: height, and width of its icon square (the stem enters under the icon). */
export const BILLBOARD_LABEL_HEIGHT_PX = 22
export const BILLBOARD_ICON_PX = 22
/** Stem of an unstacked label, and what one more step adds (a label height and a gap). */
export const BILLBOARD_STEM_PX = 26
export const BILLBOARD_STEP_PX = BILLBOARD_LABEL_HEIGHT_PX + 4
export const BILLBOARD_MAX_STEPS = 4
const PADDING_PX = 2

// The one place the stem height comes from, for the day the altitude of a
// Moyen in the air replaces it.
export function billboardStemHeight(step: number): number {
	return BILLBOARD_STEM_PX + step * BILLBOARD_STEP_PX
}

export interface BillboardAnchor {
	id: string
	/** Screen position of the ring's centre, `map.project([lon, lat])`. */
	x: number
	y: number
	/** Full label width (icon and name), in px. */
	width: number
	/** Hovered, selected or in Alerte: served first, keeps its lowest place. */
	priority?: number
	/** Names hidden in the map settings and not hovered or selected: icon only. */
	iconOnly?: boolean
}

export interface BillboardPlacement {
	step: number
	iconOnly: boolean
}

interface Rect {
	left: number
	right: number
	top: number
	bottom: number
}

function box(cx: number, cy: number, width: number, height: number): Rect {
	return {
		left: cx - width / 2,
		right: cx + width / 2,
		top: cy - height / 2,
		bottom: cy + height / 2,
	}
}

function overlaps(a: Rect, b: Rect): boolean {
	return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
}

/** Screen box of a label at `step`, padded, for collisions. */
export function billboardLabelBox(anchor: BillboardAnchor, placement: BillboardPlacement): Rect {
	const width = placement.iconOnly ? BILLBOARD_ICON_PX : anchor.width
	const left = anchor.x - BILLBOARD_ICON_PX / 2
	const bottom = anchor.y - billboardStemHeight(placement.step)
	return {
		left: left - PADDING_PX,
		right: left + width + PADDING_PX,
		top: bottom - BILLBOARD_LABEL_HEIGHT_PX - PADDING_PX,
		bottom: bottom + PADDING_PX,
	}
}

// Priority first, then top to bottom, left to right, id: never the input order, which
// follows the live position stream.
function servingOrder(anchors: readonly BillboardAnchor[]): BillboardAnchor[] {
	return [...anchors].sort((a, b) => {
		const priority = (b.priority ?? 0) - (a.priority ?? 0)
		if (priority !== 0) return priority
		if (a.y !== b.y) return a.y - b.y
		if (a.x !== b.x) return a.x - b.x
		return a.id < b.id ? -1 : 1
	})
}

function candidates(anchor: BillboardAnchor): BillboardPlacement[] {
	const list: BillboardPlacement[] = []
	for (const iconOnly of anchor.iconOnly ? [true] : [false, true]) {
		for (let step = 0; step <= BILLBOARD_MAX_STEPS; step++) list.push({ step, iconOnly })
	}
	return list
}

/**
 * One place per Moyen, greedy: each label takes its first free candidate (lowest step,
 * full label before icon only). A label without any free place stays on the shortest
 * stem, icon only: the ring and the icon carry the status, they never disappear.
 * `obstacles` are the POI markers and their names, which Moyen labels avoid.
 */
export function layoutBillboards(
	anchors: readonly BillboardAnchor[],
	obstacles: readonly LabelObstacle[] = [],
): Map<string, BillboardPlacement> {
	const rings = anchors.map((anchor) => ({
		id: anchor.id,
		rect: box(anchor.x, anchor.y, BILLBOARD_RING_PX, BILLBOARD_RING_PX),
	}))
	const fixed = obstacles.map((obstacle) =>
		box(obstacle.x, obstacle.y, obstacle.width, obstacle.height),
	)
	const placed: Rect[] = []
	const placements = new Map<string, BillboardPlacement>()
	for (const anchor of servingOrder(anchors)) {
		const isFree = (rect: Rect) =>
			!rings.some((ring) => ring.id !== anchor.id && overlaps(rect, ring.rect)) &&
			!fixed.some((other) => overlaps(rect, other)) &&
			!placed.some((other) => overlaps(rect, other))
		const placement = candidates(anchor).find((candidate) =>
			isFree(billboardLabelBox(anchor, candidate)),
		) ?? { step: 0, iconOnly: true }
		placements.set(anchor.id, placement)
		placed.push(billboardLabelBox(anchor, placement))
	}
	return placements
}

/**
 * In 3D a pile of up to SPIDERFY_CIRCLE_MAX markers is no longer fanned out: each Moyen
 * becomes a lone marker at its own position (its label rises instead); the pile's POI
 * stay a fan among themselves. A bigger pile stays the one point that counts.
 */
export function unfanMoyens(clusters: readonly MarkerCluster[]): MarkerCluster[] {
	return clusters.flatMap((cluster) => {
		if (cluster.ids.length === 1 || cluster.ids.length > SPIDERFY_CIRCLE_MAX) return [cluster]
		const moyens = cluster.ids.filter((id) => parseMarkerRefKey(id).kind === 'asset')
		const pois = cluster.ids.filter((id) => parseMarkerRefKey(id).kind !== 'asset')
		const lone = [...moyens, ...(pois.length === 1 ? pois : [])].map((id) => ({
			...cluster,
			ids: [id],
		}))
		return pois.length > 1 ? [...lone, { ...cluster, ids: pois }] : lone
	})
}
