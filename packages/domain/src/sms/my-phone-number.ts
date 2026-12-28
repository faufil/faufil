// A person's own number and « Partager mon numéro ». Both are optional,
// off by default, and changed by the person alone.
import { z } from 'zod'

import { e164PhoneNumberSchema } from './team-sms'

export const myPhoneNumberSchema = z.object({
	phoneNumber: e164PhoneNumberSchema.nullable(),
	shared: z.boolean(),
})
export type MyPhoneNumber = z.infer<typeof myPhoneNumberSchema>

/** Either field may be left out. A null `phoneNumber` removes the number, and the sharing with it. */
export const updateMyPhoneNumberInputSchema = myPhoneNumberSchema.partial()
export type UpdateMyPhoneNumberInput = z.infer<typeof updateMyPhoneNumberInputSchema>

export const SHARE_WITHOUT_NUMBER_MESSAGE = 'There is no number to share'

/**
 * What to keep after an update: `null` when no number is left (the row goes), the sharing
 * otherwise. Sharing with no number is refused, whatever the order of the two changes.
 */
export function nextMyPhoneNumber(
	before: MyPhoneNumber,
	change: UpdateMyPhoneNumberInput,
): { ok: true; value: { phoneNumber: string; shared: boolean } | null } | { ok: false } {
	const phoneNumber = change.phoneNumber === undefined ? before.phoneNumber : change.phoneNumber
	if (phoneNumber === null) return change.shared ? { ok: false } : { ok: true, value: null }
	return { ok: true, value: { phoneNumber, shared: change.shared ?? before.shared } }
}

/**
 * A teammate's number reaches the roster only if she shares it, the Operation
 * has « SMS entre équipiers » on, and it is not closed. The roster already keeps only the
 * caller's own Organization and active Affectations.
 */
export function visibleTeammatePhoneNumber(input: {
	phoneNumber: string | null
	shared: boolean | null
	teammatesEnabled: boolean
	operationClosed: boolean
}): string | null {
	if (!input.teammatesEnabled || input.operationClosed || input.shared !== true) return null
	return input.phoneNumber
}
