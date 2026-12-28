// §"Ce que cette extension coûte vraiment : du RBAC" — a thin, injectable client
// for the two Kubernetes API calls `navis-capacity`/`navis-pods` need. Talks to the
// in-cluster API server directly over HTTPS with the ServiceAccount token
// (`supervision-rbac.yaml` grants exactly `get`/`list` on pods/nodes/node-metrics, read
// only) rather than shelling out to `kubectl` — no extra binary, and every call here is
// injectable so the orchestrator script's threshold logic can be tested without a
// cluster (the acceptance criterion the issue asks for).

export interface KubernetesApiConfig {
	// "https://kubernetes.default.svc" in-cluster; overridable for tests.
	baseUrl: string
	token: string
	// TLS trust for the API server's cert is NOT handled here: the CronJob sets
	// NODE_EXTRA_CA_CERTS to the ServiceAccount's projected `ca.crt`
	// (supervision-heartbeat-cronjob.yaml), so the global `fetch` already trusts it —
	// no per-call CA plumbing needed.
	fetchImpl?: typeof fetch
}

export async function callApi(config: KubernetesApiConfig, path: string): Promise<unknown> {
	const fetchImpl = config.fetchImpl ?? fetch
	const response = await fetchImpl(`${config.baseUrl}${path}`, {
		headers: { Authorization: `Bearer ${config.token}`, Accept: 'application/json' },
	})
	if (!response.ok) {
		throw new Error(`Kubernetes API ${path} responded ${response.status}`)
	}
	return response.json()
}

// A Kubernetes "quantity" string (resource.Quantity) — the format `status.allocatable`,
// `status.capacity` and metrics-server's `usage` all share. Only the suffixes that can
// appear on a *memory* value are handled (binary Ki/Mi/Gi/Ti/Pi, decimal k/M/G/T/P, and
// bare bytes) — this client never reads a CPU quantity (`navis-capacity` watches
// memory only, see heartbeat-checks.ts).
const BINARY_SUFFIXES: Record<string, number> = {
	Ki: 1024,
	Mi: 1024 ** 2,
	Gi: 1024 ** 3,
	Ti: 1024 ** 4,
	Pi: 1024 ** 5,
}
const DECIMAL_SUFFIXES: Record<string, number> = {
	k: 1000,
	M: 1000 ** 2,
	G: 1000 ** 3,
	T: 1000 ** 4,
	P: 1000 ** 5,
}

export function parseMemoryQuantity(quantity: string): number {
	const binaryMatch = quantity.match(/^(\d+(?:\.\d+)?)(Ki|Mi|Gi|Ti|Pi)$/)
	if (binaryMatch) {
		return Number(binaryMatch[1]) * BINARY_SUFFIXES[binaryMatch[2] as keyof typeof BINARY_SUFFIXES]
	}
	const decimalMatch = quantity.match(/^(\d+(?:\.\d+)?)([kMGTP])$/)
	if (decimalMatch) {
		return (
			Number(decimalMatch[1]) * DECIMAL_SUFFIXES[decimalMatch[2] as keyof typeof DECIMAL_SUFFIXES]
		)
	}
	const bareMatch = quantity.match(/^(\d+(?:\.\d+)?)$/)
	if (bareMatch) {
		return Number(bareMatch[1])
	}
	throw new Error(`Unrecognized Kubernetes memory quantity: "${quantity}"`)
}

export interface NodeMemory {
	usedBytes: number
	totalBytes: number
}

// Combines two endpoints on purpose: metrics-server's `usage` (live, the fast-moving
// number the capacity check alerts on) and the core API's node `allocatable` (the
// denominator — what the node can actually hand out, not its raw physical RAM). A
// single-node k3s cluster always has exactly one node; this takes the first.
export async function fetchNodeMemory(config: KubernetesApiConfig): Promise<NodeMemory> {
	const [metrics, nodes] = await Promise.all([
		callApi(config, '/apis/metrics.k8s.io/v1beta1/nodes') as Promise<{
			items: Array<{ usage: { memory: string } }>
		}>,
		callApi(config, '/api/v1/nodes') as Promise<{
			items: Array<{ status: { allocatable: { memory: string } } }>
		}>,
	])
	const usageItem = metrics.items[0]
	const nodeItem = nodes.items[0]
	if (!usageItem || !nodeItem) {
		throw new Error('No node reported by the Kubernetes API (single-node cluster expected)')
	}
	return {
		usedBytes: parseMemoryQuantity(usageItem.usage.memory),
		totalBytes: parseMemoryQuantity(nodeItem.status.allocatable.memory),
	}
}

export interface RawPodContainerStatus {
	state?: {
		waiting?: { reason?: string }
	}
}

export interface RawPod {
	metadata: { name: string }
	status: {
		phase: string
		startTime?: string
		containerStatuses?: Array<RawPodContainerStatus>
		conditions?: Array<{ type: string; status: string }>
	}
}

export interface PodSnapshotDto {
	name: string
	phase: string
	startTime: Date | null
	ready: boolean
	containerStatuses: Array<{ waitingReason?: string | null }>
}

function isPodReady(pod: RawPod): boolean {
	const readyCondition = pod.status.conditions?.find((c) => c.type === 'Ready')
	return readyCondition?.status === 'True'
}

// Namespace-scoped on purpose (`supervision-rbac.yaml`'s Role, not the ClusterRole) —
// the dead man's switch for `navis-pods` only ever needs to know about this app's own
// namespace, never the rest of the shared node.
export async function fetchNamespacePods(
	config: KubernetesApiConfig,
	namespace: string,
): Promise<Array<PodSnapshotDto>> {
	const result = (await callApi(config, `/api/v1/namespaces/${namespace}/pods`)) as {
		items: Array<RawPod>
	}
	return result.items.map((pod) => ({
		name: pod.metadata.name,
		phase: pod.status.phase,
		startTime: pod.status.startTime ? new Date(pod.status.startTime) : null,
		ready: isPodReady(pod),
		containerStatuses: (pod.status.containerStatuses ?? []).map((c) => ({
			waitingReason: c.state?.waiting?.reason ?? null,
		})),
	}))
}
