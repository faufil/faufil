export interface NewItemTracker<T extends { id: string }> {
	// Returns the items from `items` not returned by any previous call —
	// every item's id is recorded as seen once this returns, whether or not it
	// was included in this call's own result. The very first call always
	// returns an empty array (seeds the "already seen" baseline from whatever
	// history already existed before tracking started, e.g. at cold app
	// start) — otherwise every pre-existing message/Broadcast would fire a
	// notification the moment polling begins.
	diff(items: T[]): T[]
}

// Shared between Broadcast and Team-chat message polling: both need
// the exact same "only notify for genuinely new items, never repeat for one
// already seen in an earlier poll" behavior, kept as one small stateful
// tracker rather than duplicating the seen-ids bookkeeping at each call site.
export function createNewItemTracker<T extends { id: string }>(): NewItemTracker<T> {
	const seenIds = new Set<string>()
	let isFirstCall = true

	return {
		diff(items: T[]): T[] {
			const newItems = isFirstCall ? [] : items.filter((item) => !seenIds.has(item.id))
			for (const item of items) seenIds.add(item.id)
			isFirstCall = false
			return newItems
		},
	}
}
