// Shows or removes one notification, one call at a time. Android can take seconds to show it
// (notify-kit first loads the badge, up to 10 s, on another thread): a removal asked meanwhile
// used to land before the display it was meant to undo, and the message stayed on screen.
//
// Here each request waits for the call before it. A request still waiting is replaced by a newer
// one, so only the last state asked is applied, never the ones in between.
//
// `shown` is what is on screen as far as this context knows, set only once the call succeeded.
// After a failure it is unknown, and the next request acts even if it asks for the same thing.

type Apply<T> = (value: T) => Promise<boolean>

interface Pending<T> {
	value: T
	apply: Apply<T>
	force: boolean
}

export interface LatestWins<T> {
	// Resolves once every request made so far is applied. `force`: act even if it is on screen.
	request(value: T, apply: Apply<T>, options?: { force?: boolean }): Promise<void>
	// What is on screen becomes unknown: the next request acts whatever it asks.
	forget(): void
}

export function latestWins<T>(same: (shown: T, next: T) => boolean): LatestWins<T> {
	let shown: { value: T } | undefined
	let pending: Pending<T> | undefined
	let draining: Promise<void> | null = null

	async function drain(): Promise<void> {
		// Never synchronous, so `draining` is set before the loop can end and clear it.
		await Promise.resolve()
		try {
			while (pending) {
				const next = pending
				pending = undefined
				if (!next.force && shown && same(shown.value, next.value)) continue
				shown = undefined
				const done = await next.apply(next.value).catch(() => false)
				if (done) shown = { value: next.value }
			}
		} finally {
			draining = null
		}
	}

	return {
		request(value, apply, { force = false } = {}) {
			// A forced request stays forced when a newer one replaces it before it runs.
			pending = { value, apply, force: force || (pending?.force ?? false) }
			draining ??= drain()
			return draining
		},
		forget() {
			shown = undefined
		},
	}
}
