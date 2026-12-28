// The "Serveur" signal of the "À traiter" encart, in its own module so
// `instance-attention-signals.ts` keeps only the list and its sorting.
import { db, desc, lte, serverMetricsSamples } from '@faufil/db'
import {
	SERVER_LOAD_RESOURCES,
	SERVER_LOAD_WINDOW_MS,
	findServerLoadProblems,
	readServerLoad,
	serverConfig,
} from '@faufil/domain'
import { z } from 'zod'

export const serverLoadSignalSchema = z.object({
	// The machine itself: disk, memory, CPU or network past a threshold of the
	// newest minute point. The thresholds are the heartbeats' (@faufil/domain, one source):
	// a warning level reads `medium`, an alert level `high`. Carries percentages of a
	// machine resource, nothing nominative.
	kind: z.literal('serverLoad'),
	severity: z.enum(['high', 'medium']),
	count: z.number(),
	resources: z.array(
		z.object({
			resource: z.enum(SERVER_LOAD_RESOURCES),
			level: z.enum(['warn', 'alert']),
			percent: z.number(),
		}),
	),
})

export type ServerLoadSignal = z.infer<typeof serverLoadSignalSchema>

export async function computeServerLoadSignal(now: Date): Promise<ServerLoadSignal | null> {
	// The newest minute point only ("calculé sur le dernier point minute"), and only if it is
	// recent: a stopped collection is the heartbeats' dead man's switch to report, not this.
	const [latest] = await db
		.select()
		.from(serverMetricsSamples)
		.where(lte(serverMetricsSamples.capturedAt, now))
		.orderBy(desc(serverMetricsSamples.capturedAt))
		.limit(1)
	if (!latest) return null

	const reading = readServerLoad([latest], {
		now,
		windowMs: SERVER_LOAD_WINDOW_MS,
		networkCapacityMbps: serverConfig().metrics.networkCapacityMbps,
	})
	const resources = findServerLoadProblems(reading)
	if (resources.length === 0) return null

	return {
		kind: 'serverLoad',
		severity: resources.some((r) => r.level === 'alert') ? 'high' : 'medium',
		count: resources.length,
		resources,
	}
}
