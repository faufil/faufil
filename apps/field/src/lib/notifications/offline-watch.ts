// When the tracking notification says « Sans réseau ». Android can cut the network of an app in
// the background while the phone is on Wi-Fi, and NetInfo may never hear it come back. So:
//
// - an offline signal shows nothing for 15 seconds, the delay of the Liaison banner;
// - then Android is asked again (not the last value NetInfo kept) before anything shows;
// - a position the server accepted after the signal proves the network works, and clears it.
//
// The time « depuis » is when this JS context first saw the network gone.

import { LIAISON_BANNER_GRACE_MS } from '../liaison'

export interface OfflineWatchDeps {
	// Asks Android for the network again. True: online.
	refresh: () => Promise<boolean>
	// Called once the 15 seconds are over, to render again.
	recheck: () => void
}

let since: Date | null = null
let confirmed = false
let timer: ReturnType<typeof setTimeout> | null = null

function clear(): null {
	since = null
	confirmed = false
	if (timer) clearTimeout(timer)
	timer = null
	return null
}

function schedule(delayMs: number, recheck: () => void): void {
	if (timer) return
	timer = setTimeout(() => {
		timer = null
		recheck()
	}, delayMs)
}

export async function watchOffline(
	{
		online,
		now,
		lastReportedAtMs,
	}: { online: boolean; now: Date; lastReportedAtMs: number | null },
	deps: OfflineWatchDeps,
): Promise<{ since: Date } | null> {
	const positionWentThrough =
		since !== null && lastReportedAtMs !== null && lastReportedAtMs > since.getTime()
	if (online || positionWentThrough) return clear()
	since ??= now
	if (confirmed) return { since }
	const waited = now.getTime() - since.getTime()
	if (waited < LIAISON_BANNER_GRACE_MS) {
		schedule(LIAISON_BANNER_GRACE_MS - waited, deps.recheck)
		return null
	}
	const outageSince = since
	if (await deps.refresh()) return clear()
	// A newer render cleared it, or started another outage, while Android answered.
	if (since !== outageSince) return null
	confirmed = true
	return { since }
}

// The app comes back to the foreground: ask Android again before showing it.
export function doubtOffline(): void {
	confirmed = false
}

export function resetOfflineWatch(): void {
	clear()
}
