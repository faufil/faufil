// The Operation's SMS settings, and the key of a SOS attempt.
import { z } from 'zod'

import { toE164 } from '../phone-number'
import { smsSosAttemptShortId } from './sms-record'

/** A number already in E.164 form (`+33612345678`), as the Coordination app sends it. */
export const e164PhoneNumberSchema = z.string().refine((value) => {
	const result = toE164('', value)
	return value.startsWith('+') && result.ok && result.e164 === value
}, 'Not an E.164 phone number')

export const TEAM_SMS_NAME_MAX_LENGTH = 60

/** In Pause, only the SOS goes by SMS; a position received by SMS or radio is refused. */
export const PAUSED_POSITION_REFUSED_MESSAGE = 'The Moyen is paused: its position is not recorded'

export const teamSmsSettingsSchema = z.object({
	number: e164PhoneNumberSchema.nullable(),
	name: z.string().trim().min(1).max(TEAM_SMS_NAME_MAX_LENGTH).nullable(),
	enabled: z.boolean(),
	teammatesEnabled: z.boolean(), // « SMS entre équipiers », off by default
})
export type TeamSmsSettings = z.infer<typeof teamSmsSettingsSchema>

export const updateTeamSmsSettingsInputSchema = teamSmsSettingsSchema.partial().extend({
	operationId: z.string().uuid(),
})

/** What the App Terrain gets: only when the setting is on and the number filled. */
export const teamSmsContactSchema = z
	.object({ number: z.string(), name: z.string().nullable() })
	.nullable()

export function teamSmsContact(
	settings: TeamSmsSettings | undefined,
): z.infer<typeof teamSmsContactSchema> {
	if (!settings?.enabled || !settings.number) return null
	return { number: settings.number, name: settings.name }
}

/** `attemptId`, the queue's own id for this SOS, kept on the Alerte it opens. */
export const raiseSosInputSchema = z.object({
	operationId: z.string().uuid(),
	attemptId: z.string().min(1).max(64).optional(),
})

const toHex = (bytes: Uint8Array) =>
	Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

/**
 * The key an Alerte keeps for a SOS attempt: the attempt's short id, as the SMS link
 * carries it. The queue knows the whole id, the link only its short id: both give this key.
 */
export function smsSosAttemptKey(attempt: string | Uint8Array): string {
	return toHex(typeof attempt === 'string' ? smsSosAttemptShortId(attempt) : attempt)
}
