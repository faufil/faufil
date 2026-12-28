import { type SQL, inArray, isNull, logEntries, not, or } from '@faufil/db'
import { logEntryEventCodeSchema } from '@faufil/domain'
import { z } from 'zod'

// The codes « Actions » can leave out, e.g. the session starts that drown
// everything else. A manual entry has no code and always stays.
export const excludeCodesSchema = z.array(logEntryEventCodeSchema).max(100).optional()

export function excludeCodesCondition(codes: z.infer<typeof excludeCodesSchema>): SQL | undefined {
	if (!codes?.length) return undefined
	return or(isNull(logEntries.code), not(inArray(logEntries.code, codes)))
}
