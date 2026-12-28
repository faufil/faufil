import { z } from 'zod'

// Better Auth's default `minPasswordLength` (no override in packages/db/src/auth.ts,
// confirmed against node_modules/better-auth's create-context.mjs) — named here so the
// pre-submit French message states the real bound instead of letting the raw English
// "Password too short" reach the user post-submit.
export const RESET_PASSWORD_MIN_LENGTH = 8

// The email field only exists so the app can sign the user straight in after a
// successful reset/activation — Better Auth's `/reset-password` endpoint
// never returns the account's email, and never establishes a session itself.
export const resetPasswordFormSchema = z
	.object({
		email: z.string().email(),
		newPassword: z.string().min(RESET_PASSWORD_MIN_LENGTH),
		confirmPassword: z.string().min(1),
	})
	.refine((data) => data.newPassword === data.confirmPassword, {
		path: ['confirmPassword'],
	})
export type ResetPasswordFormInput = z.infer<typeof resetPasswordFormSchema>

export interface ResetPasswordCopy {
	titleKey: string
	submitKey: string
	// Shown only on the safety-net screen (auto sign-in failed after a successful
	// reset/activation) — must stay context-aware too, or an activation link falls
	// back to talking about "réinitialisation" on that one failure path.
	successKey: string
	// Review fix, round 3: shown when there's no token at all, or the server
	// rejects the one that was there (expired/already-used) — the ticket's own
	// Further Notes call this the most likely scenario for an activation link
	// specifically, so it must stay context-aware for the same reason successKey
	// does, or that one screen-state reintroduces the "réinitialisation" contresens
	// on a first activation.
	invalidTokenKey: string
}

// This one screen is reached from two different links: a genuine "forgot
// password" request (no `context`) and a new-organization activation link
// (`context=activation`, appended in apps/api/scripts/provision-org.ts, the only place
// that builds the activation `resetRedirectTo`). Neither the token nor the account
// itself carries this distinction — it travels only as this search param.
export function resolveResetPasswordCopy(context: string | undefined): ResetPasswordCopy {
	if (context === 'activation') {
		return {
			titleKey: 'auth.activationTitle',
			submitKey: 'auth.activationSubmit',
			successKey: 'auth.activationSuccess',
			invalidTokenKey: 'auth.activationInvalidToken',
		}
	}
	return {
		titleKey: 'auth.resetPasswordTitle',
		submitKey: 'auth.resetPasswordSubmit',
		successKey: 'auth.resetPasswordSuccess',
		invalidTokenKey: 'auth.resetPasswordInvalidToken',
	}
}

// Review fix: the email may already be known — carried in the URL by
// provision-org.ts's activation link or by login-page.tsx's forgot-password
// redirect — in which case the person must never be made to type it again.
// Single source of truth for that decision, shared by the form's default
// value and by whether the field is left editable.
export interface ResetPasswordEmailField {
	defaultEmail: string
	emailReadOnly: boolean
}

export function resolveResetPasswordEmailField(
	emailFromUrl: string | undefined,
): ResetPasswordEmailField {
	return {
		defaultEmail: emailFromUrl ?? '',
		emailReadOnly: emailFromUrl !== undefined && emailFromUrl !== '',
	}
}

interface ResetPasswordAuthError {
	code?: string
}

// Better Auth's error `message` is raw English — translate by `code`, the one stable
// field, never by `message`. PASSWORD_TOO_SHORT/TOO_LONG should normally be pre-empted
// client-side by `resetPasswordFormSchema` above; this is only the server-side
// backstop (a stale client, or a future `minPasswordLength` change). `context` is
// needed for INVALID_TOKEN only: Better Auth returns
// this same code for both an expired and an already-used token, and an activation
// link must keep saying "activation", not "réinitialisation", when it happens.
export function resolveResetPasswordErrorKey(
	error: ResetPasswordAuthError | null | undefined,
	context: string | undefined,
): string {
	switch (error?.code) {
		case 'PASSWORD_TOO_SHORT':
			return 'auth.passwordTooShort'
		case 'PASSWORD_TOO_LONG':
			return 'auth.passwordTooLong'
		case 'INVALID_TOKEN':
			return resolveResetPasswordCopy(context).invalidTokenKey
		default:
			return 'common.mutationError'
	}
}

// Review fix, round 2: an expired or already-used link (Better Auth returns
// `INVALID_TOKEN` for both, confirmed against better-auth's password.mjs) must not be
// a dead end — the ticket's own Further Notes call an expired activation link "the
// most likely scenario" for a tester opening their invite two days late. Single
// source of truth for when to offer a way out (a link back to `/login`, which already
// hosts the "Mot de passe oublié" form to request a fresh one): no token at all in the
// URL, or the server rejected the one that was there.
export function shouldOfferResetPasswordRecovery(
	hasToken: boolean,
	errorCode: string | undefined,
): boolean {
	return !hasToken || errorCode === 'INVALID_TOKEN'
}
