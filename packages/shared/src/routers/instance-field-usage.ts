import { requireInstanceManager } from '../authorization'
import { fieldUsageSchema, getFieldUsage } from '../instance-field-usage'
import { protectedProcedure } from '../trpc'

// App Terrain usage over 30 days, for the Terrain tab of the instance
// administration. Totals only, so not written to the Instance register.
export const instanceFieldUsageProcedure = protectedProcedure
	.output(fieldUsageSchema)
	.query(async ({ ctx }) => {
		await requireInstanceManager(ctx.session)
		return getFieldUsage()
	})
