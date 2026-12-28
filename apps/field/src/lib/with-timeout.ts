// A storage/Keychain read that hangs (a locked Keychain, a corrupted
// AsyncStorage entry the native layer chokes on, a degraded emulator) leaves
// the app stranded on the splash screen forever: App.tsx's bootstrap awaits
// several of these in one `Promise.all` before it ever renders anything else,
// and nothing today bounds how long that wait can take. Same race-not-abort
// reasoning as fetch-timeout.ts's `createTimeoutFetch`: there is no
// cancellation primitive for Keychain/AsyncStorage, so the original promise
// is left running, but the caller stops waiting on it and moves on with a
// safe default instead — recoverable beats uninterruptible.
//
// Unlike `createTimeoutFetch`, this never rejects. A bootstrap read timing
// out or throwing is an expected, occasional thing (a fresh install, first
// launch after an OS update, a degraded device) that should degrade to
// `fallback` rather than propagate a rejection every caller would have to
// handle identically anyway — see App.tsx, which needs `tokenLoaded` to
// become true no matter what happened to any one read.
export async function withTimeoutFallback<T>(
	promise: Promise<T>,
	timeoutMs: number,
	fallback: T,
	onFailure: (reason: unknown, timedOut: boolean) => void,
): Promise<T> {
	let timer: ReturnType<typeof setTimeout> | undefined
	const guarded = promise.then((value): { timedOut: false; value: T } => ({
		timedOut: false,
		value,
	}))
	// The loser of the race below must not surface as an unhandled rejection
	// once it eventually settles with nobody left awaiting it directly.
	guarded.catch(() => {})
	const expiry = new Promise<{ timedOut: true }>((resolve) => {
		timer = setTimeout(() => resolve({ timedOut: true }), timeoutMs)
	})
	try {
		const result = await Promise.race([guarded, expiry])
		if (result.timedOut) {
			onFailure(new Error(`timed out after ${timeoutMs} ms`), true)
			return fallback
		}
		return result.value
	} catch (error) {
		onFailure(error, false)
		return fallback
	} finally {
		clearTimeout(timer)
	}
}
