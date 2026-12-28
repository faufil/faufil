// (amended §c, 2026-08-31) — "qui surveille le surveillant": the cluster
// checks that the watcher (Uptime Kuma) itself responds, and alerts by a channel that
// does NOT live on the watcher's own machine if it doesn't. The amendment is explicit
// that this can only be SMTP — the watcher's own ntfy relay is exactly what a dead
// watcher takes down with it, so alerting through it would deliver nothing in the one
// case that matters.
//
// This reuses the existing `sendEmail` transport (packages/db/src/email.ts)
// and `FEEDBACK_NOTIFY_EMAIL` (navis-config) — the operator's address already used for
// the tester→operator feedback ping (@faufil/shared's feedback-notify.ts). No new secret
// or configmap key: the issue only asks the five UPTIME_PUSH_* URLs come from
// navis-secrets, and this is the one alert that must never depend on those.

import { sendEmail } from '@faufil/db'
import { escapeHtml } from '@faufil/domain'

export interface UptimeKumaReachableInput {
	origin: string
	fetchImpl?: typeof fetch
	timeoutMs?: number
}

// Derives the watcher's own origin from any one of the five push URLs — they all point
// at the same Uptime Kuma instance over the WireGuard tunnel (10.99.0.2:3001).
// No dedicated env var: the push URLs already carry this, and adding a
// second place to configure the same host would be one more thing to keep in sync.
export function deriveUptimeKumaOrigin(pushUrls: Array<string | undefined>): string | null {
	for (const url of pushUrls) {
		if (!url) continue
		try {
			return new URL(url).origin
		} catch {
			// Malformed URL — try the next one rather than crashing the whole heartbeat run.
		}
	}
	return null
}

// A plain reachability probe — Uptime Kuma's own root serves its web UI (200) whenever
// the process is up, so any response at all (even a redirect/404) counts as "reachable";
// only a network failure or timeout means the watcher itself is the thing that's down.
export async function isUptimeKumaReachable({
	origin,
	fetchImpl = fetch,
	timeoutMs = 5_000,
}: UptimeKumaReachableInput): Promise<boolean> {
	try {
		const controller = new AbortController()
		const timeout = setTimeout(() => controller.abort(), timeoutMs)
		try {
			await fetchImpl(origin, { signal: controller.signal })
			return true
		} finally {
			clearTimeout(timeout)
		}
	} catch {
		return false
	}
}

export interface NotifyReciprocityFailureInput {
	origin: string
	operatorEmail: string | undefined
	send?: typeof sendEmail
}

// Best-effort, like every other operator email in this codebase (feedback-notify.ts) —
// a failed send here must never crash the heartbeat run, since the CronJob itself must
// stay a silent, no-noise Job even when this alert can't be delivered either.
export async function notifyReciprocityFailure({
	origin,
	operatorEmail,
	send = sendEmail,
}: NotifyReciprocityFailureInput): Promise<void> {
	if (!operatorEmail) {
		console.log(
			'[supervision:heartbeat] reciprocity: watcher unreachable, but no FEEDBACK_NOTIFY_EMAIL configured — self-hosted without supervision is nominal',
		)
		return
	}
	try {
		await send({
			to: operatorEmail,
			subject: '[Faufil supervision] le veilleur ne répond plus',
			html: `<p>Le contrôle de réciprocité n'a pas pu joindre le veilleur Uptime Kuma à <code>${escapeHtml(origin)}</code>.</p><p>Ceci est le seul canal qui ne dépend pas de la machine du veilleur.</p>`,
		})
	} catch (error) {
		console.error(
			'[supervision:heartbeat] reciprocity: failed to send the SMTP alert itself',
			error,
		)
	}
}
