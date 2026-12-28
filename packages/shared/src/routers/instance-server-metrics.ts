// `instanceAdmin.serverMetrics`, the read behind the "Serveur" tab. Merged into the
// `instanceAdmin` namespace (router.ts) rather than added to instance-admin.ts, which is
// already past the file-size budget. Machine-level numbers name no one, so the read is not
// audited, like getStats.
import { serverMetricsPeriodSchema } from '@faufil/domain'
import { z } from 'zod'

import { requireInstanceManager } from '../authorization'
import { getServerMetrics, serverMetricsOutputSchema } from '../server-metrics'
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
