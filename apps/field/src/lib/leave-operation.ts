import type { AssetStatusCode } from '@faufil/domain'

// The one status field this needs — the per-Operation status list rows carry
// more (assetStatusDefinitionSchema), but resolving "which one is `unavailable`"
// only ever reads id + code. Exported so pause-now.ts's identical lookup
// shares this shape rather than redeclaring it.
export interface StatusRow {
	id: string
	code: AssetStatusCode | null
}

// Releasing the Moyen when the user leaves the Operation.
//
// Leaving used to be purely local (clear storage, navigate) — the Moyen kept its
// last status (e.g. `active`) on the PC even though the crew was gone. Now leaving
// also flips it to `unavailable` server-side (via `asset.setMyStatus`), so the PC
// sees the Moyen released. It pairs with the « Indisponible » position cut, but doesn't
// depend on it.
//
// Best-effort and side-effect-only: any failure — offline, no `unavailable` status
// defined, no active Assignment — is swallowed so the local departure is NEVER
// blocked (best-effort acceptance criterion). A no-op when the user has no active
// Assignment (no Moyen to release). Kept pure — the caller passes thunks for the
// two effects — so it's unit-testable without a tRPC client or a rendered screen.
export async function releaseMoyenOnLeave(params: {
	hasActiveAssignment: boolean
	loadStatuses: () => Promise<readonly StatusRow[]>
	setUnavailable: (statusId: string) => Promise<unknown>
}): Promise<void> {
	const { hasActiveAssignment, loadStatuses, setUnavailable } = params
	if (!hasActiveAssignment) return
	try {
		const statuses = await loadStatuses()
		const unavailable = statuses.find((status) => status.code === 'unavailable')
		if (!unavailable) return
		await setUnavailable(unavailable.id)
	} catch {
		// Best-effort: never let a failed release trap the user in the operation.
	}
}

// "ce qui protège le porteur du téléphone ne se met pas
// derrière ce qui informe le PC". `handleLeaveOperation` used to `await
// releaseMoyenOnLeave(...)` — whose `setUnavailable` was a react-query `mutateAsync` —
// before stopping tracking. With `onlineManager` wired, a mutation attempted
// offline goes `isPaused` and that promise **never settles**, so `stopTracking` was
// never reached even though the screen's own `finally` still navigated away: the SDK
// kept running, unstoppable, behind a screen the user believed they'd left.
//
// The fix is ordering, made explicit and provable here rather than left to the shape of
// a `try`/`finally`: `stopTracking` runs and settles first (its own failures already
// swallowed internally, same as every other real ending in stop-tracking.ts), then
// `navigateToPicker` runs synchronously, and only then is `releaseMoyen` started —
// fire-and-forget, never awaited by this function, so nothing it does (or fails to
// settle) can delay the two steps that must never depend on the network or the PC.
export async function leaveOperation(params: {
	stopTracking: () => Promise<void>
	navigateToPicker: () => void
	releaseMoyen: () => Promise<void>
}): Promise<void> {
	const { stopTracking, navigateToPicker, releaseMoyen } = params
	try {
		await stopTracking()
	} catch (error) {
		// Never let a failed stop strand the user on the current screen — same
		// best-effort spirit `stopPositionTracking` already applies to its own
		// storage writes; the departure itself must always complete.
		console.warn('[leaveOperation] stopping tracking failed', error)
	} finally {
		navigateToPicker()
	}
	// Not awaited on purpose (see header comment) — and never allowed to surface as an
	// unhandled rejection, since a caller's own release thunk is not guaranteed to
	// swallow its failures the way `releaseMoyenOnLeave` does.
	void releaseMoyen().catch(() => {})
}
