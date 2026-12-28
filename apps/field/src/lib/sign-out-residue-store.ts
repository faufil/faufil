// "la déconnexion explicite draine l'outbox avant d'effacer, et annonce le résidu
// non drainé s'il y en a." useSignOut.ts records here right before it navigates away
// (its component tree unmounts on sign-out); the login screen it lands on reads and
// clears it once, the same read-once-and-clear shape a toast would use.
let pendingResidueCount: number | null = null

export function recordSignOutResidue(count: number): void {
	if (count <= 0) return
	pendingResidueCount = count
}

export function consumeSignOutResidue(): number | null {
	const count = pendingResidueCount
	pendingResidueCount = null
	return count
}

// Test-only reset — same precedent as `__resetSessionRevocationForTests`.
export function __resetSignOutResidueForTests(): void {
	pendingResidueCount = null
}
