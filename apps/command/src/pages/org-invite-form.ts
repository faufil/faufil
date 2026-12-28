import { z } from 'zod'

import { OrgInviteError } from '@/lib/org-invite-api'

// The claim page's own form schema, so each refusal carries an i18n key
// the page translates (Zod's default messages are English). The server
// re-validates with `acceptOrganizationProvisioningInviteInputSchema`, including
// the consent of a TRIAL invite, which it reads from the invite's own Tier.
export const ORG_INVITE_PASSWORD_MIN_LENGTH = 8

export function orgInviteFormSchema(isTrial: boolean) {
	return z.object({
		organizationName: z.string().trim().min(1, 'orgInvite.errorOrganizationNameRequired'),
		adminName: z.string().trim().min(1, 'orgInvite.errorAdminNameRequired'),
		password: z.string().min(ORG_INVITE_PASSWORD_MIN_LENGTH, 'auth.passwordTooShort'),
		trialConsent: z
			.boolean()
			.optional()
			.refine((checked) => !isTrial || checked === true, 'orgInvite.errorConsentRequired'),
	})
}
export type OrgInviteFormInput = z.infer<ReturnType<typeof orgInviteFormSchema>>

// The stable codes of apps/api/src/org-invite.ts (OrgInviteErrorCode), never the raw message.
// A refusal about a step-1 field names it: the form goes back there, on the field.
const ERRORS: Partial<Record<string, { key: string; field?: 'organizationName' | 'email' }>> = {
	TAG_TAKEN: { key: 'orgInvite.errorTagTaken', field: 'organizationName' },
	EMAIL_TAKEN: { key: 'orgInvite.errorEmailTaken', field: 'email' },
	CONSENT_REQUIRED: { key: 'orgInvite.errorConsentRequired' },
}
const errorOf = (error: unknown) =>
	error instanceof OrgInviteError ? ERRORS[error.code] : undefined
export const orgInviteErrorKey = (error: unknown) => errorOf(error)?.key ?? 'orgInvite.errorGeneric'
export const orgInviteErrorField = (error: unknown) => errorOf(error)?.field

// What happens once the account exists. The logo goes up only after sign-in,
// through the ordinary authenticated upload: there is no upload route without a
// session. A failed upload never holds the person back, the page says to add the
// logo in Identité instead.
export type OrgInviteArrival = 'signInFailed' | 'arrived' | 'arrivedWithoutLogo'

export async function arriveAfterOrgInviteClaim(steps: {
	signIn: () => Promise<boolean>
	logo: File | null
	uploadLogo: (file: File) => Promise<string>
	saveLogo: (url: string) => Promise<unknown>
}): Promise<OrgInviteArrival> {
	const signedIn = await steps.signIn().catch(() => false)
	if (!signedIn) return 'signInFailed'
	if (!steps.logo) return 'arrived'
	try {
		await steps.saveLogo(await steps.uploadLogo(steps.logo))
		return 'arrived'
	} catch {
		return 'arrivedWithoutLogo'
	}
}
