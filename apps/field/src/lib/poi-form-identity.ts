// The identity/vanish decisions behind CreatePoiSheet's reseed guard, kept
// pure and tested here rather than inline in the component (same "the decision has
// its place there, not in the component" split as toast-queue.ts draws for
// ToastHost). `poi` is `poi.list`'s row: repolled every 15s and live-invalidated by
// realtime `poi.updated` events, so its object identity changes on any
// remote edit even when its id doesn't — reseeding a form on the object rather than
// the id would reset whatever the field User was mid-typing under their fingers.

/**
 * Whether a form should reseed from the given POI — only when a *different* POI (by
 * id) has been handed in, never merely because the same POI's object identity
 * changed underneath an unrelated remote edit.
 */
export function shouldReseedPoiForm(poiId: string | undefined, seenPoiId: string | null): boolean {
	return poiId !== undefined && poiId !== seenPoiId
}

/**
 * Whether the previously-open POI disappeared out from under the form (deleted, or
 * edited out of the caller's visibility) rather than the form being closed
 * deliberately. `hasPoi` goes false either way — a deliberate close is what's
 * expected to clear `seenPoiId` first, which is the only thing that tells the two
 * apart.
 */
export function isPoiVanished(hasPoi: boolean, seenPoiId: string | null): boolean {
	return seenPoiId !== null && !hasPoi
}
