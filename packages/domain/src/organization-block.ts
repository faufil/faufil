// An Instance Manager blocks a `TRIAL` Organization after an abuse report, and
// unblocks it later. Shared: the server reads the inputs, the App Coordination names the
// refusal and counts what the closure leaves running.
import { z } from 'zod'

// The message of the FORBIDDEN that every gesture a blocked Organization may no longer
// make throws: create or open an Operation, invite, create a join or public link, join.
export const ORGANIZATION_BLOCKED = 'ORGANIZATION_BLOCKED'

export const ORGANIZATION_BLOCK_REASON_MAX_LENGTH = 500

// The reason goes to the Registre d'instance only, never to the members.
export const organizationBlockInputSchema = z.object({
	organizationId: z.string().uuid(),
	reason: z.string().trim().min(1).max(ORGANIZATION_BLOCK_REASON_MAX_LENGTH),
})
export type OrganizationBlockInput = z.infer<typeof organizationBlockInputSchema>

// What the confirmation window says before the block closes the open Operations: how
// many there are, and the Sorties en solo and Alertes still running in them.
export const organizationBlockWarningsSchema = z.object({
	openOperations: z.number().int().min(0),
	soloOutings: z.number().int().min(0),
	alerts: z.number().int().min(0),
})
export type OrganizationBlockWarnings = z.infer<typeof organizationBlockWarningsSchema>
