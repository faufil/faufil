// Logout must deregister this device from the registry *before* the
// session is destroyed, so the server stops addressing notifications to a responder
// who has left (the scenario that bites: a phone shared between two shifts, where the
// next shift would otherwise get the previous one's pushes).
//
// Two hard rules, both encoded here as a pure, dependency-injected core so they're
// unit-testable without a device, a native module, or a React render:
//   1. Deregister happens while still authenticated — before `signOut()`.
//   2. Deregister failure NEVER blocks logout: an offline logout must still complete
//      locally. A row left behind dies on its own when its address goes stale, or is
//      overwritten by the next registration (the registry is unique on address).
//
// Account deletion is covered separately and server-side: `deviceRegistrations.userId`
// is ON DELETE CASCADE, so deleting the user removes its device rows; the client path
// still routes through here, where the (now unauthenticated) deregister simply fails
// and is tolerated.
export interface SignOutDeps {
	// Deregister a specific address from the registry (→ trpc `device.deregister`).
	deregister: (address: string) => Promise<unknown>
	// The address this device last registered, or null if none / unreadable.
	loadAddress: () => Promise<string | null>
	// Forget the persisted address once successfully deregistered.
	clearAddress: () => Promise<void>
	// Destroy the local session (better-auth signOut + token clear).
	signOut: () => Promise<void>
	onError?: (error: unknown) => void
}

export async function signOutWithDeregister(deps: SignOutDeps): Promise<void> {
	const address = await deps.loadAddress().catch(() => null)
	if (address) {
		try {
			await deps.deregister(address)
			await deps.clearAddress()
		} catch (error) {
			// Tolerated — do NOT rethrow: logout must complete even offline.
			deps.onError?.(error)
		}
	}
	await deps.signOut()
}
