// What each service of a namespace uses, read from the in-cluster Kubernetes API for
// the "Faufil" block of the Server tab. Kept apart from kubernetes-api.ts (the heartbeat
// client) so each stays small.
import { type KubernetesApiConfig, callApi, parseMemoryQuantity } from './kubernetes-api'

// A CPU quantity as metrics-server reports it: nanocores ("1234567n"), microcores
// ("250u"), millicores ("250m") or whole cores ("2"). Returned in cores.
const CPU_SCALE: Record<string, number> = { n: 1e-9, u: 1e-6, m: 1e-3, '': 1 }

export function parseCpuQuantity(quantity: string): number {
	const match = quantity.match(/^(\d+(?:\.\d+)?)([num]?)$/)
	if (!match) throw new Error(`Unrecognized Kubernetes CPU quantity: "${quantity}"`)
	return Number(match[1]) * (CPU_SCALE[match[2] as string] as number)
}

export interface ServiceUsageReading {
	memBytes: number | null
	cpuCores: number | null
	restartCount: number
}

// What each service of a namespace uses right now. A service is the pods that share
// the `app` label (api, postgres, mqtt, photon, ors…); its memory and CPU come from
// metrics-server, its `restartCount` (cumulative, summed over its pods' containers) from the
// pod statuses. Read-only and namespaced: the API's own Role (`api-metrics-rbac.yaml`) grants
// `get`/`list` on `pods` and `pods.metrics.k8s.io` of the `navis` namespace and nothing else.
export async function fetchNamespaceServiceUsage(
	config: KubernetesApiConfig,
	namespace: string,
): Promise<Record<string, ServiceUsageReading>> {
	const [pods, metrics] = await Promise.all([
		callApi(config, `/api/v1/namespaces/${namespace}/pods`) as Promise<{
			items: Array<{
				metadata: { name: string; labels?: Record<string, string> }
				status: { containerStatuses?: Array<{ restartCount?: number }> }
			}>
		}>,
		callApi(config, `/apis/metrics.k8s.io/v1beta1/namespaces/${namespace}/pods`) as Promise<{
			items: Array<{
				metadata: { name: string }
				containers: Array<{ usage: { memory: string; cpu: string } }>
			}>
		}>,
	])
	const serviceOfPod = new Map<string, string>()
	const services: Record<string, ServiceUsageReading> = {}
	for (const pod of pods.items) {
		const service = pod.metadata.labels?.app
		if (!service) continue
		serviceOfPod.set(pod.metadata.name, service)
		const entry = services[service] ?? { memBytes: null, cpuCores: null, restartCount: 0 }
		services[service] = entry
		const statuses = pod.status.containerStatuses ?? []
		entry.restartCount += statuses.reduce((sum, status) => sum + (status.restartCount ?? 0), 0)
	}
	for (const pod of metrics.items) {
		const service = serviceOfPod.get(pod.metadata.name)
		const entry = service ? services[service] : undefined
		if (!entry) continue
		for (const container of pod.containers) {
			entry.memBytes = (entry.memBytes ?? 0) + parseMemoryQuantity(container.usage.memory)
			entry.cpuCores = (entry.cpuCores ?? 0) + parseCpuQuantity(container.usage.cpu)
		}
	}
	return services
}
