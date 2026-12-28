// The pure part of the grouped-selection gestures: Maj + clic
// over a range of cards, Maj + glisser over the map, Ctrl/Cmd + A in the panel.

type WithId = { id: string }

// The Moyens in the order the panel shows them: the shown Équipes in their order, then
// the Moyens without one. A Moyen the filter hides is not in `assetsByTeam` at all.
export function displayedAssetOrder(
	visibleTeams: readonly WithId[],
	assetsByTeam: ReadonlyMap<string, readonly WithId[]>,
	unassignedAssets: readonly WithId[],
): string[] {
	return [
		...visibleTeams.flatMap((team) => assetsByTeam.get(team.id) ?? []),
		...unassignedAssets,
	].map((asset) => asset.id)
}

// Every Moyen from the anchor to the target, both included; null when there is no
// anchor to start from (none yet, or hidden by the filter since), so the gesture
// falls back to a plain click.
export function rangeSelection(
	displayedIds: readonly string[],
	anchorId: string | null,
	targetId: string,
): string[] | null {
	if (anchorId === null) return null
	const from = displayedIds.indexOf(anchorId)
	const to = displayedIds.indexOf(targetId)
	if (from === -1 || to === -1) return null
	return displayedIds.slice(Math.min(from, to), Math.max(from, to) + 1)
}

export type ScreenPoint = { x: number; y: number }
export type ScreenBox = { left: number; top: number; right: number; bottom: number }

export function screenBox(start: ScreenPoint, end: ScreenPoint): ScreenBox {
	return {
		left: Math.min(start.x, end.x),
		top: Math.min(start.y, end.y),
		right: Math.max(start.x, end.x),
		bottom: Math.max(start.y, end.y),
	}
}

export function idsInScreenBox(
	points: readonly (ScreenPoint & { assetId: string })[],
	box: ScreenBox,
): string[] {
	return points
		.filter((p) => p.x >= box.left && p.x <= box.right && p.y >= box.top && p.y <= box.bottom)
		.map((p) => p.assetId)
}

// A text field keeps its own select-all; the pastille checkbox does not count as one.
export function isSelectAllShortcut(event: {
	key: string
	ctrlKey: boolean
	metaKey: boolean
	target: EventTarget | null
}): boolean {
	if (event.key.toLowerCase() !== 'a' || !(event.ctrlKey || event.metaKey)) return false
	const target = event.target
	if (!(target instanceof Element)) return true
	if (target instanceof HTMLTextAreaElement) return false
	if (target instanceof HTMLInputElement) return target.type === 'checkbox'
	return !target.closest('[contenteditable=""], [contenteditable="true"]')
}

// What a selection click carries: a card's click, or the pastille checkbox's change
// (React fires a checkbox's onChange from its click, so `nativeEvent` has the keys).
export type SelectGesture = { shiftKey: boolean }

export function gestureOf(event: { nativeEvent: Event }): SelectGesture {
	const native = event.nativeEvent
	return { shiftKey: 'shiftKey' in native && native.shiftKey === true }
}
