import {
	DEFAULT_ACTIVITY_ID,
	DEFAULT_ACTIVITY_LOCALE,
	type OrganizationTier,
	activityIdSchema,
	activityLocaleSchema,
} from '@faufil/domain'

// A clean, expected failure (bad tier, taken tag/email, already provisioned) — the CLI
// prints its message and exits non-zero, distinct from an unexpected crash.
export class ProvisionError extends Error {}

export interface ProvisionChoiceInput {
	tier: OrganizationTier
	/** `--activity`: whose Types are copied (`general` when absent). */
	activity?: string
	/** `--locale`: their language, `fr` (when absent) or `en`. */
	locale?: string
}

// The values `provision:org` checks before any account exists: the Tier, and the Activity
// and language of the copied Types.
export function validateProvisionChoice(input: ProvisionChoiceInput) {
	if (input.tier !== 'FREE' && input.tier !== 'PAID') {
		throw new ProvisionError(`Invalid tier "${input.tier}" (expected FREE or PAID).`)
	}
	const activity = activityIdSchema.safeParse(input.activity ?? DEFAULT_ACTIVITY_ID)
	if (!activity.success) throw new ProvisionError(`Unknown activity "${input.activity}".`)
	const locale = activityLocaleSchema.safeParse(input.locale ?? DEFAULT_ACTIVITY_LOCALE)
	if (!locale.success) throw new ProvisionError(`Invalid locale "${input.locale}" (fr or en).`)
	return { activity: activity.data, locale: locale.data }
}
