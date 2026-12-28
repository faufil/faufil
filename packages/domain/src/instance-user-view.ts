import { z } from 'zod'

// The views of the Administration d'instance « Utilisateurs » list (mockup
// admin-06). « absent » follows INACTIVE_USER_AFTER_DAYS (recent-accounts.ts), the rule
// of the « À traiter » signal that opens it.
export const instanceUserViewSchema = z.enum(['all', 'managers', 'absent', 'agents'])
export type InstanceUserView = z.infer<typeof instanceUserViewSchema>
