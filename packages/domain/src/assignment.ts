import { z } from 'zod'

// CONTEXT.md — Assignment: timestamped User↔Asset association, valid at a given
// instant (0 or 1 Asset per User per Operation). `endedAt: null` means active.
export const assignmentSchema = z.object({
	id: z.string().uuid(),
	operationId: z.string().uuid(),
	// Nullable since account deletion anonymizes the assignment row
	// (keep who crewed which Moyen and when, drop the name) instead of deleting it.
	// Only closed history rows can carry a null: an *active* assignment always names
	// a live User, and `deleteMyAccount` ends it before anonymizing.
	userId: z.string().nullable(),
	assetId: z.string().uuid(),
	startedAt: z.date(),
	endedAt: z.date().nullable(),
	createdAt: z.date(),
	updatedAt: z.date(),
})
export type Assignment = z.infer<typeof assignmentSchema>

export const createAssignmentInputSchema = z.object({
	operationId: z.string().uuid(),
	userId: z.string(),
	assetId: z.string().uuid(),
})
export type CreateAssignmentInput = z.infer<typeof createAssignmentInputSchema>

// Dropping a User onto "sans équipe" (`teamId: null`) or any Team creates a
// `temporary` personal Asset and assigns them. `organizationId`/`operationId` are
// explicit (no Team to derive them from) and re-checked by requireOperationEditScope.
export const createTemporaryAssetForUserInputSchema = z.object({
	operationId: z.string().uuid(),
	organizationId: z.string().uuid(),
	userId: z.string(),
	teamId: z.string().uuid().nullable(),
})
export type CreateTemporaryAssetForUserInput = z.infer<
	typeof createTemporaryAssetForUserInputSchema
>

// The self-service switch; the caller's identity is resolved server-side.
export const changeMyAssetInputSchema = z.object({
	operationId: z.string().uuid(),
	assetId: z.string().uuid(),
})
export type ChangeMyAssetInput = z.infer<typeof changeMyAssetInputSchema>

// « Créer mon moyen »: Organization and person come from the session.
export const createMyAssetInputSchema = z.object({
	operationId: z.string().uuid(),
	name: z.string().trim().min(1),
	assetTypeId: z.string().uuid(),
})

// Refusal of a SOS or Sortie en solo without a Moyen (« Aucun moyen affecté. »).
export const NO_ACTIVE_ASSIGNMENT_MESSAGE = 'No active Assignment on this Operation'
