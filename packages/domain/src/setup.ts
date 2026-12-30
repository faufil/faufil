import { z } from 'zod'

import { activityChoiceSchema } from './activity'

// The self-hosted first-run `/setup` wizard. `setup.status` tells
// the client whether the wizard is available (self-hosted tier AND no account yet);
// `setup.createFirstAdmin` creates the first user + first Organization in one step
// and promotes the user to Org ADMIN + Instance Manager. Both are public (no
// session exists yet), guarded server-side by the same availability check.
export const setupStatusSchema = z.object({
	available: z.boolean(),
	// The App PC "Créer une organisation" affordance reads this: on cloud
	// (invite-only via provision:org) self-service Org creation is
	// against policy, so the client hides the button entirely; self-hosted keeps
	// it, nothing else restricting multi-org use there.
	deploymentMode: z.enum(['self-hosted', 'cloud']),
})
export type SetupStatus = z.infer<typeof setupStatusSchema>

// Password minimum mirrors the shell-account activation
// (operation-invitation.completeShellAccount) — 8 chars.
export const createFirstAdminInputSchema = activityChoiceSchema.extend({
	name: z.string().min(1),
	email: z.string().email(),
	password: z.string().min(8),
	organizationName: z.string().min(1),
	organizationTag: z.string().min(1),
	// Proves the caller has access to the server: `FAUFIL_SETUP_TOKEN`, or the
	// token the API prints in its log at startup while no account exists.
	setupToken: z.string().trim().min(1),
})
export type CreateFirstAdminInput = z.infer<typeof createFirstAdminInputSchema>
