// A subscription that calls `events.next()` by hand (no `for await`) leaves the
// bus iterator open when it ends: its listener stays attached and buffers every later
// event for good. Call this in a `finally`. Not awaited: closing settles only once the
// pending `next()` does, i.e. at the next event, and the subscription must not wait.
export function closeBusIterator(events: AsyncIterator<unknown>): void {
	void events.return?.()
}
