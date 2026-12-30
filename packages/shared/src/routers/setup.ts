import { db, eq, instanceManagers, users } from '@faufil/db'
import { createFirstAdminInputSchema, organizationSchema, setupStatusSchema } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { getDeploymentMode } from '../deployment-mode'
import { matchesSetupToken } from '../setup-token'
import { publicProcedure, router } from '../trpc'
import { provisionOrganization } from './organization'
import { createFirstAccount } from './setup-account'
import { firstAdminSetupAvailable } from './setup-availability'
import { toSetupError } from './setup-error'

export const setupRouter = router({
	status: publicProcedure.output(setupStatusSchema).query(async () => ({
		available: await firstAdminSetupAvailable(),
		deploymentMode: getDeploymentMode(),
	})),

	createFirstAdmin: publicProcedure
		.input(createFirstAdminInputSchema)
		.output(organizationSchema)
		.mutation(async ({ input }) => {
			// Re-checked server-side on every call (the `status` query is advisory): a cloud
			// instance, or one where an account already exists, can never bootstrap through here.
			if (!(await firstAdminSetupAvailable())) {
				throw new TRPCError({
					code: 'FORBIDDEN',
					message: 'First-admin setup is not available on this instance.',
				})
			}
			// Without the token, a visitor who reaches a fresh instance first
			// cannot take it over. Checked after availability so a locked instance
			// never tells whether a guess was right.
			if (!matchesSetupToken(input.setupToken)) {
				throw new TRPCError({ code: 'FORBIDDEN', message: 'SETUP_TOKEN_INVALID' })
			}

			const userId = await createFirstAccount(input)

			try {
				const organization = await provisionOrganization({
					ownerUserId: userId,
					name: input.organizationName,
					tag: input.organizationTag,
					// The self-hosted first Org is open-core FREE; the
					// PAID tier is only ever set by Faufil at cloud provisioning time.
					tier: 'FREE',
					activity: input.activity,
					locale: input.locale,
				})
				// Sole operator of a self-hosted mono-org instance ⇒ also Instance Manager,
				// which resolves the IM bootstrap chicken-and-egg on this tier (the
				// `FAUFIL_INITIAL_INSTANCE_MANAGER_EMAIL` env path no longer being required
				// for a fresh deploy).
				await db.insert(instanceManagers).values({ userId })
				return organization
			} catch (error) {
				// Roll back the just-created account so `/setup` stays available for a
				// retry rather than locking on a half-provisioned first user. (Any partial
				// Organization row left behind is harmless — it has no ADMIN and a retry
				// creates a fresh one; a failed first-run is a broken deploy regardless.)
				await db
					.delete(users)
					.where(eq(users.id, userId))
					.catch(() => {})
				throw toSetupError(error)
			}
		}),
})
