// The "dedans vers dehors" half of supervision. Run by the
// `supervision-heartbeat` CronJob every 5 minutes (infra/k8s/supervision-heartbeat-cronjob.yaml),
// reusing the apps/api image like the other standalone scripts in this directory
// (purge-device-debug-logs.ts, check-perimeter-guard-violations.ts) — same operational
// shape, no second image to build or maintain.
//
//   pnpm --filter @faufil/api supervision:heartbeat
//
// Eight checks, each independent and each best-effort — a bug or an outage in one must
// never stop the others from running or turn this Job `Error` (the issue is explicit:
// "un CronJob en Error toutes les 5 minutes serait un bruit permanent"). The pure
// threshold logic lives in src/supervision/*.ts and is unit-tested without a cluster;
// this file is only the I/O wiring — invoke, log, ping, exit 0. `runCheck` below is the
// one shared shape ("compute a HeartbeatResult, ping it, never throw") every heartbeat
// but reciprocity goes through — reciprocity has no HeartbeatResult/push URL of its own
// to ping (it alerts by SMTP instead), so it stays a standalone function.
//
//   navis-realtime  — SELECT max(receivedAt) FROM positions
//   navis-disk      — statfs on the postgres PVC, mounted read-only
//   navis-capacity  — node memory usage via metrics-server + allocatable via the core API
//   navis-pods      — CrashLoopBackOff / Failed / stuck-not-Ready in the navis namespace
//   navis-cpu       — CPU mean of the last 10 minutes, from the minute points
//   navis-network   — busiest direction's mean against FAUFIL_NETWORK_CAPACITY_MBPS
//   navis-raid      — every mdadm mirror complete, read off /proc/mdstat
//   reciprocity     — is Uptime Kuma itself reachable; alerts by SMTP if not
//
// Outside k3s (self-hosted) there is no Kubernetes API: navis-pods is skipped with a
// message and navis-capacity reads the memory off the minute points instead of metrics-server.
// A check with no recent minute point (collection stopped) withholds its ping on purpose, so
// Uptime Kuma alerts: that is the dead man's switch.
//
// `navis-backup` is NOT pinged here — infra/k8s/backup/pg-backup.sh pings it directly on
// its own success path, so the backup signals itself with nothing else to query.

import { readFileSync } from 'node:fs'

import { db, desc, gte, max, pool, positions, serverMetricsSamples } from '@faufil/db'
import { SERVER_LOAD_WINDOW_MS, serverConfig } from '@faufil/domain'

import { readDiskUsage } from '../src/supervision/disk-usage'
import {
	CAPACITY_THRESHOLDS,
	DISK_THRESHOLDS,
	type HeartbeatResult,
	checkPods,
	checkRealtimeFreshness,
	checkUsage,
} from '../src/supervision/heartbeat-checks'
import {
	type KubernetesApiConfig,
	fetchNamespacePods,
	fetchNodeMemory,
} from '../src/supervision/kubernetes-api'
import { checkCpu, checkMemoryFromPoints, checkNetwork } from '../src/supervision/load-checks'
import { checkRaid, readMdstat } from '../src/supervision/raid-check'
import {
	deriveUptimeKumaOrigin,
	isUptimeKumaReachable,
	notifyReciprocityFailure,
} from '../src/supervision/reciprocity'
import { pingHeartbeat } from '../src/supervision/uptime-push'

// The PVC `data-postgres-0` (StatefulSet `postgres`, volumeClaimTemplate `data`),
// mounted read-only at this path by the CronJob purely so `statfs` can read it; nothing
// here ever touches the data itself. Keep this in sync with the `volumeMounts` entry in
// supervision-heartbeat-cronjob.yaml.
const POSTGRES_PVC_MOUNT_PATH = process.env.SUPERVISION_DISK_PATH ?? '/postgres-pvc'

const SERVICE_ACCOUNT_DIR = '/var/run/secrets/kubernetes.io/serviceaccount'
const NAVIS_NAMESPACE = 'navis'

function readKubernetesToken(): string | null {
	try {
		return readFileSync(`${SERVICE_ACCOUNT_DIR}/token`, 'utf-8').trim()
	} catch {
		// Not running in-cluster (local dev, CI) — navis-capacity/navis-pods simply skip.
		return null
	}
}

function kubernetesApiBaseUrl(): string {
	const host = process.env.KUBERNETES_SERVICE_HOST ?? 'kubernetes.default.svc'
	const port = process.env.KUBERNETES_SERVICE_PORT_HTTPS ?? '443'
	return `https://${host}:${port}`
}

// The one shape every heartbeat but reciprocity shares: compute a HeartbeatResult, ping
// it, never throw. A rejection escaping to main()'s Promise.all would otherwise reach
// the top-level catch and process.exit(1) mid-flight, cutting off whichever other
// checks hadn't finished their own async ping yet.
async function runCheck(
	name: string,
	url: string | undefined,
	compute: () => Promise<HeartbeatResult | null>,
): Promise<void> {
	try {
		const result = await compute()
		if (result === null) {
			console.log(
				`[supervision:heartbeat] ${name}: no recent minute point (collection stopped?), withholding ping`,
			)
			return
		}
		await pingHeartbeat({ name, url, ...result })
	} catch (error) {
		console.error(`[supervision:heartbeat] ${name}: check failed, withholding ping`, error)
	}
}

async function skipNoKubernetesConfig(name: string): Promise<void> {
	console.log(
		`[supervision:heartbeat] ${name}: no in-cluster ServiceAccount token (not running in k3s), skipping`,
	)
}

// The minute points of the load window, newest first.
function readRecentMinutePoints(now: Date) {
	return db
		.select()
		.from(serverMetricsSamples)
		.where(gte(serverMetricsSamples.capturedAt, new Date(now.getTime() - SERVER_LOAD_WINDOW_MS)))
		.orderBy(desc(serverMetricsSamples.capturedAt))
}

async function runReciprocityCheck(pushUrls: Array<string | undefined>): Promise<void> {
	// isUptimeKumaReachable/notifyReciprocityFailure already never throw on their own
	// (see reciprocity.ts) — this try/catch is defensive, keeping the same "never
	// reject" shape as runCheck above.
	try {
		const origin = deriveUptimeKumaOrigin(pushUrls)
		if (!origin) {
			console.log(
				'[supervision:heartbeat] reciprocity: no UPTIME_PUSH_* configured — supervision not set up, skipping (nominal for self-hosted)',
			)
			return
		}
		const reachable = await isUptimeKumaReachable({ origin })
		if (reachable) {
			console.log(`[supervision:heartbeat] reciprocity: watcher reachable at ${origin}`)
			return
		}
		console.error(
			`[supervision:heartbeat] reciprocity: watcher unreachable at ${origin} — alerting by SMTP`,
		)
		await notifyReciprocityFailure({ origin, operatorEmail: process.env.FEEDBACK_NOTIFY_EMAIL })
	} catch (error) {
		console.error('[supervision:heartbeat] reciprocity: check failed', error)
	}
}

async function main(): Promise<void> {
	const token = readKubernetesToken()
	const kubernetesConfig: KubernetesApiConfig | null = token
		? { baseUrl: kubernetesApiBaseUrl(), token }
		: null

	const pushUrls = {
		realtime: process.env.UPTIME_PUSH_REALTIME,
		disk: process.env.UPTIME_PUSH_DISK,
		capacity: process.env.UPTIME_PUSH_CAPACITY,
		pods: process.env.UPTIME_PUSH_PODS,
		cpu: process.env.UPTIME_PUSH_CPU,
		network: process.env.UPTIME_PUSH_NETWORK,
		raid: process.env.UPTIME_PUSH_RAID,
	}
	const networkCapacityMbps = serverConfig().metrics.networkCapacityMbps
	// One read of the load window shared by navis-cpu, navis-network and the self-hosted
	// navis-capacity; each check awaits it inside its own runCheck, so a failure stays contained.
	const now = new Date()
	const minutePoints = readRecentMinutePoints(now)
	minutePoints.catch(() => {}) // the awaiting check logs the error; this only prevents an unhandled rejection

	// Independent and best-effort — one check's failure must never prevent the others
	// from running or pinging (see the file-level comment).
	await Promise.all([
		runReciprocityCheck(Object.values(pushUrls)),

		runCheck('navis-realtime', pushUrls.realtime, async () => {
			// `receivedAt`, not `capturedAt` — see heartbeat-checks.ts's
			// checkRealtimeFreshness doc comment for why a queued offline catch-up frame
			// would make a live pipe look falsely stale under `capturedAt`.
			const [row] = await db.select({ lastReceivedAt: max(positions.receivedAt) }).from(positions)
			return checkRealtimeFreshness({
				lastReceivedAt: row?.lastReceivedAt ?? null,
				now: new Date(),
			})
		}),

		runCheck('navis-disk', pushUrls.disk, async () => {
			const { usedBytes, totalBytes } = readDiskUsage(POSTGRES_PVC_MOUNT_PATH)
			return checkUsage({ label: 'disk', usedBytes, totalBytes, thresholds: DISK_THRESHOLDS })
		}),

		kubernetesConfig
			? runCheck('navis-capacity', pushUrls.capacity, async () => {
					const { usedBytes, totalBytes } = await fetchNodeMemory(kubernetesConfig)
					return checkUsage({
						label: 'capacity',
						usedBytes,
						totalBytes,
						thresholds: CAPACITY_THRESHOLDS,
					})
				})
			: runCheck('navis-capacity', pushUrls.capacity, async () => {
					console.log(
						'[supervision:heartbeat] navis-capacity: no in-cluster ServiceAccount token, reading memory from the minute points',
					)
					return checkMemoryFromPoints({ points: await minutePoints, now })
				}),

		kubernetesConfig
			? runCheck('navis-pods', pushUrls.pods, async () => {
					const pods = await fetchNamespacePods(kubernetesConfig, NAVIS_NAMESPACE)
					return checkPods({ pods, now: new Date() })
				})
			: skipNoKubernetesConfig('navis-pods'),

		runCheck('navis-cpu', pushUrls.cpu, async () => {
			return checkCpu({ points: await minutePoints, now })
		}),

		networkCapacityMbps === undefined
			? Promise.resolve(
					console.log(
						'[supervision:heartbeat] navis-network: FAUFIL_NETWORK_CAPACITY_MBPS not set, skipping',
					),
				)
			: runCheck('navis-network', pushUrls.network, async () => {
					return checkNetwork({
						points: await minutePoints,
						now,
						capacityMbps: networkCapacityMbps,
					})
				}),

		// No UPTIME_PUSH_RAID: pingHeartbeat logs and skips (a server without software RAID).
		runCheck('navis-raid', pushUrls.raid, async () => checkRaid({ mdstat: readMdstat() })),
	])
}

main()
	.then(() => pool.end())
	.then(() => process.exit(0))
	.catch(async (error) => {
		// Reached only by a bug outside the checks' own try/catch above (e.g. the DB pool
		// itself refusing a connection) — still exits non-zero so a truly broken
		// deployment is visible in `kubectl get cronjob`, distinct from "one check
		// alerted", which is silent by design.
		console.error('[supervision:heartbeat] failed', error)
		await pool.end()
		process.exit(1)
	})
