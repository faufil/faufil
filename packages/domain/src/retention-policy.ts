import { z } from 'zod'

// 0 would anonymize an Operation closed by mistake at the next sweep.
// organizationSchema stays at min(0) so a 0 written before this bound stays readable.
export const RETENTION_WINDOW_DAYS_BOUNDS = { min: 1, max: 3650 } as const
// What `retentionWindowDays: null` means: the window is never off, only its length changes.
export const DEFAULT_RETENTION_WINDOW_DAYS = 180

const retentionWindowDaysSchema = z
	.number()
	.int()
	.min(RETENTION_WINDOW_DAYS_BOUNDS.min)
	.max(RETENTION_WINDOW_DAYS_BOUNDS.max)

// Same Admin-only-write shape as updateAppLockPolicyInputSchema
// (organization.ts), its own procedure/input for the same reason: narrower gate than
// updateOrganizationInputSchema's EDITOR/ADMIN.
export const updateRetentionPolicyInputSchema = z.object({
	id: z.string().uuid(),
	retentionWindowDays: retentionWindowDaysSchema.nullable(),
})
export type UpdateRetentionPolicyInput = z.infer<typeof updateRetentionPolicyInputSchema>

// The count of closed Operations a shorter window would anonymize.
export const retentionPreviewInputSchema = z.object({
	id: z.string().uuid(),
	retentionWindowDays: retentionWindowDaysSchema,
})
