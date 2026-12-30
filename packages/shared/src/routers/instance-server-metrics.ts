// `instanceAdmin.serverMetrics`, the read behind Santé, merged into the `instanceAdmin`
// namespace (router.ts) to keep instance-admin.ts within its size budget. Machine-level
// numbers name no one, so the read is not audited, like getStats.
import { serverMetricsPeriodSchema } from '@faufil/domain'
import { z } from 'zod'

import { requireInstanceManager } from '../authorization'
import { getServerMetrics } from '../server-metrics'
import { serverMetricsOutputSchema } from '../server-metrics-schema'
import { protectedProcedure, router } from '../trpc'

export const instanceServerMetricsRouter = router({
	serverMetrics: protectedProcedure
		.input(z.object({ period: serverMetricsPeriodSchema }))
		.output(serverMetricsOutputSchema)
		.query(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)
			return getServerMetrics(input.period)
		}),
})
