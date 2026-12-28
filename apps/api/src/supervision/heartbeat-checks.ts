// The pure predicates behind the three "dedans vers dehors"
// heartbeats (plus two added later: capacity, pods). Kept separate from the
// orchestrator script (scripts/supervision-heartbeat.ts) so every threshold is
// unit-testable without a real cluster, Postgres, or Kubernetes API — the acceptance
// criterion the issue asks for directly.
//
// Each check returns a `HeartbeatStatus`, never throws, and carries a human-readable
// `message` for the CronJob's own logs (`kubectl logs`) — the only visibility a failed
// check gets, since the supervision design deliberately pushes nothing else out of the cluster.

import {
	CAPACITY_THRESHOLDS,
	CPU_THRESHOLDS,
	DISK_THRESHOLDS,
	NETWORK_THRESHOLDS,
	type UsageThresholds,
} from '@faufil/domain'

// The thresholds live in @faufil/domain (one source shared with the "À traiter"
// signal); re-exported so this module stays the one place the script and its tests import from.
export { CAPACITY_THRESHOLDS, CPU_THRESHOLDS, DISK_THRESHOLDS, NETWORK_THRESHOLDS }
export type { UsageThresholds }

export type HeartbeatStatus = 'ok' | 'warn' | 'alert'

export interface HeartbeatResult {
	status: HeartbeatStatus
	message: string
}

// The daemon writes a position roughly every 3s (default
// `intervalMs`, fake-positions.ts) for every ACTIVE TRAINING Operation it discovers,
// re-discovering every 45s (`rediscoverMs`). This CronJob itself polls every 5 minutes
// (supervision-heartbeat-cronjob.yaml) — 10 minutes gives two full poll cycles of
// margin (absorbs one missed tick, a slow re-discovery, or a CronJob run that itself
// runs a little late) while still catching a genuinely dead pipe within two cycles,
// which is the whole point of this check: `/health` stays 200 through an outage like this.
export const REALTIME_HEARTBEAT_MAX_AGE_MS = 10 * 60 * 1000

// A rolling deploy (`api`/`command`) routinely takes a pod through
// "Running but not Ready" for a while; deploy.yml itself budgets `--timeout=120s` for
// that to settle. Five minutes is comfortably above that budget (one full CronJob poll
// cycle of margin) so a normal deploy never trips this, while a pod stuck not-ready for
// two consecutive polls still does.
export const POD_NOT_READY_GRACE_MS = 5 * 60 * 1000

export interface RealtimeCheckInput {
	lastReceivedAt: Date | null
	now: Date
	maxAgeMs?: number
}

// §"3.1" — freshness of the realtime pipe, read off `positions.receivedAt` (the
// server's own insert time), never `capturedAt`. `capturedAt` is the client-supplied GPS
// timestamp, and a device catching up on a queued offline backlog (§4 outbox) writes old
// `capturedAt` values through a perfectly live pipe — exactly the trap
// `INSTANTANEOUS_FRAME_MAX_LAG_SECONDS` (@faufil/domain) already exists to avoid for the
// Supervision drill-down. `receivedAt` is the honest "is anything landing right now" signal.
export function checkRealtimeFreshness({
	lastReceivedAt,
	now,
	maxAgeMs = REALTIME_HEARTBEAT_MAX_AGE_MS,
}: RealtimeCheckInput): HeartbeatResult {
	if (lastReceivedAt === null) {
		return { status: 'alert', message: 'no position has ever been received' }
	}
	const ageMs = now.getTime() - lastReceivedAt.getTime()
	if (ageMs > maxAgeMs) {
		return {
			status: 'alert',
			message: `last position received ${Math.round(ageMs / 1000)}s ago (max ${Math.round(maxAgeMs / 1000)}s)`,
		}
	}
	return { status: 'ok', message: `last position received ${Math.round(ageMs / 1000)}s ago` }
}

export interface UsageCheckInput {
	label: string
	usedBytes: number
	totalBytes: number
	thresholds: UsageThresholds
}

// Shared by `navis-disk` and `navis-capacity` — both are "percentage of a byte budget
// used" checks against a two-tier threshold, differing only in their numbers and where
// the bytes come from (`df` vs. `metrics-server`).
export function checkUsage({
	label,
	usedBytes,
	totalBytes,
	thresholds,
}: UsageCheckInput): HeartbeatResult {
	if (totalBytes <= 0) {
		return { status: 'alert', message: `${label}: total size unknown or zero` }
	}
	const percentUsed = (usedBytes / totalBytes) * 100
	const rounded = percentUsed.toFixed(1)
	if (percentUsed >= thresholds.alertPercent) {
		return {
			status: 'alert',
			message: `${label}: ${rounded}% used (>= ${thresholds.alertPercent}%)`,
		}
	}
	if (percentUsed >= thresholds.warnPercent) {
		return { status: 'warn', message: `${label}: ${rounded}% used (>= ${thresholds.warnPercent}%)` }
	}
	return { status: 'ok', message: `${label}: ${rounded}% used` }
}

export interface PodContainerStatus {
	waitingReason?: string | null
}

export interface PodSnapshot {
	name: string
	phase: string
	startTime: Date | null
	ready: boolean
	containerStatuses: Array<PodContainerStatus>
}

export interface PodsCheckInput {
	pods: Array<PodSnapshot>
	now: Date
	gracePeriodMs?: number
}

// Two traps, both handled here:
//   - a completed Job's pod (`Succeeded`) is excluded outright, never evaluated;
//   - a pod that is `Running` but not `Ready` is only a problem once it has had
//     `gracePeriodMs` to settle — a rolling deploy takes every pod through that state
//     briefly, and alerting on it would make every deploy a false alarm.
// `Failed` and a `CrashLoopBackOff` container alert at once: waiting does not fix them.
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one pass over the pods, each branch is one of the alert rules listed above
export function checkPods({
	pods,
	now,
	gracePeriodMs = POD_NOT_READY_GRACE_MS,
}: PodsCheckInput): HeartbeatResult {
	const reasons: Array<string> = []
	for (const pod of pods) {
		if (pod.phase === 'Succeeded') continue // completed Job pod — never a problem
		if (pod.phase === 'Failed') {
			reasons.push(`${pod.name}: Failed`)
			continue
		}
		const crashLooping = pod.containerStatuses.find((c) => c.waitingReason === 'CrashLoopBackOff')
		if (crashLooping) {
			reasons.push(`${pod.name}: CrashLoopBackOff`)
			continue
		}
		if (!pod.ready) {
			const since = pod.startTime
				? now.getTime() - pod.startTime.getTime()
				: Number.POSITIVE_INFINITY
			if (since > gracePeriodMs) {
				reasons.push(
					`${pod.name}: not Ready for ${Math.round(since / 1000)}s (grace ${Math.round(gracePeriodMs / 1000)}s)`,
				)
			}
		}
	}
	if (reasons.length > 0) {
		return { status: 'alert', message: reasons.join('; ') }
	}
	return { status: 'ok', message: `${pods.length} pod(s) healthy` }
}
