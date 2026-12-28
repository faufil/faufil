// The dead man's switch itself: a `Push` monitor URL is only ever hit
// when a check is green (`ok`/`warn` — a warning is still "up", see heartbeat-checks.ts;
// only `alert` withholds the ping). Uptime Kuma alerts on its own, from the *absence* of
// a ping, which is the entire mechanism that also covers "the cluster vanished entirely"
// for free (the main reason for this design).
//
// A missing URL is a nominal, silent no-op ("Une URL absente ne doit pas faire
// échouer le job") — a self-hosted deployment with no supervision configured at all is
// the expected default, not an error, and this CronJob must never turn `Error` from that.
//
// The supervision design is explicit that what transits through the ntfy.sh relay
// stays "un nom de moniteur neutre et un code HTTP" — the relay's topic is public to
// anyone who guesses its name, unlike Uptime Kuma's own access-controlled dashboard.
// `alert` already withholds the ping outright (see the early return below), so any
// message naming a specific pod/service (heartbeat-checks.ts's checkPods can) never
// reaches this function's fetch call at all — only an `ok`/`warn` message ever can, and
// those only ever carry a generic label + a percentage (checkUsage) or an age in
// seconds (checkRealtimeFreshness), never a pod name, a position or an Organization
// name. §3's "l'avertissement passe par le canal" needs *some* differentiated signal to
// reach Uptime Kuma for a warning to mean anything (its Push protocol has no third
// state beyond up/down) — `msg` is that signal, kept to the same generic vocabulary.

import type { HeartbeatStatus } from './heartbeat-checks'

export interface PingHeartbeatInput {
	name: string
	url: string | undefined
	status: HeartbeatStatus
	message: string
	fetchImpl?: typeof fetch
}

// Never throws — logs and returns. A failed push (Uptime Kuma itself unreachable, a
// timeout, ...) is exactly the situation the dead man's switch already degrades
// gracefully from: the watcher alerts on the next missed ping either way.
export async function pingHeartbeat({
	name,
	url,
	status,
	message,
	fetchImpl = fetch,
}: PingHeartbeatInput): Promise<void> {
	if (!url) {
		console.log(`[supervision:heartbeat] ${name}: no push URL configured, skipping (${message})`)
		return
	}
	if (status === 'alert') {
		console.error(`[supervision:heartbeat] ${name}: ALERT, withholding ping — ${message}`)
		return
	}
	const pushUrl = new URL(url)
	// Uptime Kuma's Push monitor protocol: `status=up` keeps the monitor green even for
	// a `warn` ("l'avertissement passe par le canal, il ne coupe pas le
	// ping"); `msg` carries the human-readable detail into the monitor's own history.
	pushUrl.searchParams.set('status', 'up')
	pushUrl.searchParams.set('msg', message)
	try {
		const response = await fetchImpl(pushUrl.toString())
		if (!response.ok) {
			console.error(`[supervision:heartbeat] ${name}: push responded ${response.status}`)
			return
		}
		console.log(`[supervision:heartbeat] ${name}: ${status} — ${message}`)
	} catch (error) {
		console.error(`[supervision:heartbeat] ${name}: push failed`, error)
	}
}
