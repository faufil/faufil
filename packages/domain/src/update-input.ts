import { z } from 'zod'

// An `update` carrying only `id` reached Drizzle, which threw "No values to
// set", and the API answered 500. The update input schema of each editable entity
// ends with `.superRefine(requireUpdateFields)`, so an empty change is a 400 before
// any query.
export const EMPTY_UPDATE_ISSUE = 'empty-update'

// A field set to `null` is a change (it clears the value); only absent or
// `undefined` fields count as "nothing to change".
export function requireUpdateFields(input: Record<string, unknown>, ctx: z.RefinementCtx): void {
	const changed = Object.entries(input).some(([key, value]) => key !== 'id' && value !== undefined)
	if (!changed) ctx.addIssue({ code: z.ZodIssueCode.custom, message: EMPTY_UPDATE_ISSUE })
}
