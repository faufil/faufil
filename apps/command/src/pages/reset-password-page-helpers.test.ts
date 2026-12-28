import { describe, expect, it } from 'vitest'

import {
	RESET_PASSWORD_MIN_LENGTH,
	resetPasswordFormSchema,
	resolveResetPasswordCopy,
	resolveResetPasswordEmailField,
	resolveResetPasswordErrorKey,
	shouldOfferResetPasswordRecovery,
} from './reset-password-page-helpers'

describe('resolveResetPasswordCopy', () => {
	it('returns activation copy for an activation link', () => {
		expect(resolveResetPasswordCopy('activation')).toEqual({
			titleKey: 'auth.activationTitle',
			submitKey: 'auth.activationSubmit',
			successKey: 'auth.activationSuccess',
			invalidTokenKey: 'auth.activationInvalidToken',
		})
	})

	it('returns reset copy when the context is absent (genuine forgot-password link)', () => {
		expect(resolveResetPasswordCopy(undefined)).toEqual({
			titleKey: 'auth.resetPasswordTitle',
			submitKey: 'auth.resetPasswordSubmit',
			successKey: 'auth.resetPasswordSuccess',
			invalidTokenKey: 'auth.resetPasswordInvalidToken',
		})
	})

	it('falls back to reset copy for an unrecognized context value', () => {
		expect(resolveResetPasswordCopy('bogus')).toEqual({
			titleKey: 'auth.resetPasswordTitle',
			submitKey: 'auth.resetPasswordSubmit',
			successKey: 'auth.resetPasswordSuccess',
			invalidTokenKey: 'auth.resetPasswordInvalidToken',
		})
	})

	it('never talks about "réinitialisation" on the activation success fallback', () => {
		// spec-review finding: the auto-sign-in-failed safety net must stay
		// context-aware too, or an activation link falls back to reset copy.
		expect(resolveResetPasswordCopy('activation').successKey).not.toBe('auth.resetPasswordSuccess')
	})

	it('never talks about "réinitialisation" on the activation invalid-token message', () => {
		// Review finding, round 3: an expired activation link is the ticket's
		// own highest-value scenario to get right — it must not fall back to
		// reset copy either.
		expect(resolveResetPasswordCopy('activation').invalidTokenKey).not.toBe(
			'auth.resetPasswordInvalidToken',
		)
	})
})

describe('resetPasswordFormSchema', () => {
	const base = { email: 'a@b.com', newPassword: 'longenough', confirmPassword: 'longenough' }

	it('accepts a valid email with matching passwords at least the minimum length', () => {
		expect(resetPasswordFormSchema.safeParse(base).success).toBe(true)
	})

	it('rejects a password shorter than RESET_PASSWORD_MIN_LENGTH', () => {
		const short = 'a'.repeat(RESET_PASSWORD_MIN_LENGTH - 1)
		const result = resetPasswordFormSchema.safeParse({
			...base,
			newPassword: short,
			confirmPassword: short,
		})
		expect(result.success).toBe(false)
	})

	it('rejects a confirmation that does not match the new password', () => {
		const result = resetPasswordFormSchema.safeParse({ ...base, confirmPassword: 'different' })
		expect(result.success).toBe(false)
		if (!result.success) {
			expect(result.error.issues.some((issue) => issue.path.join('.') === 'confirmPassword')).toBe(
				true,
			)
		}
	})

	it('rejects an invalid email', () => {
		expect(resetPasswordFormSchema.safeParse({ ...base, email: 'not-an-email' }).success).toBe(
			false,
		)
	})
})

describe('resolveResetPasswordEmailField', () => {
	// Review finding — the reset screen must never make the person retype
	// an email Faufil already knows: the activation link's admin address, or the
	// one they just typed on the "Mot de passe oublié" form.
	it('pre-fills and locks the field when the email arrived via the URL', () => {
		expect(resolveResetPasswordEmailField('a@b.com')).toEqual({
			defaultEmail: 'a@b.com',
			emailReadOnly: true,
		})
	})

	it('leaves the field empty and editable when no email arrived via the URL', () => {
		expect(resolveResetPasswordEmailField(undefined)).toEqual({
			defaultEmail: '',
			emailReadOnly: false,
		})
	})

	it('treats an empty-string search param the same as absent', () => {
		expect(resolveResetPasswordEmailField('')).toEqual({
			defaultEmail: '',
			emailReadOnly: false,
		})
	})
})

describe('resolveResetPasswordErrorKey', () => {
	it('maps PASSWORD_TOO_SHORT to the translated too-short key regardless of context', () => {
		expect(resolveResetPasswordErrorKey({ code: 'PASSWORD_TOO_SHORT' }, undefined)).toBe(
			'auth.passwordTooShort',
		)
		expect(resolveResetPasswordErrorKey({ code: 'PASSWORD_TOO_SHORT' }, 'activation')).toBe(
			'auth.passwordTooShort',
		)
	})

	it('maps PASSWORD_TOO_LONG to the translated too-long key regardless of context', () => {
		expect(resolveResetPasswordErrorKey({ code: 'PASSWORD_TOO_LONG' }, undefined)).toBe(
			'auth.passwordTooLong',
		)
	})

	it('maps INVALID_TOKEN to the reset invalid-token key when there is no activation context', () => {
		expect(resolveResetPasswordErrorKey({ code: 'INVALID_TOKEN' }, undefined)).toBe(
			'auth.resetPasswordInvalidToken',
		)
	})

	it('maps INVALID_TOKEN to the activation invalid-token key for an activation link', () => {
		// Review finding, round 3: Better Auth returns INVALID_TOKEN for both an
		// expired and an already-used token — an activation link expiring (the ticket's
		// own highest-value scenario) must not say "réinitialisation".
		expect(resolveResetPasswordErrorKey({ code: 'INVALID_TOKEN' }, 'activation')).toBe(
			'auth.activationInvalidToken',
		)
	})

	it('falls back to the generic mutation error for an unknown or missing code', () => {
		expect(resolveResetPasswordErrorKey(undefined, undefined)).toBe('common.mutationError')
		expect(resolveResetPasswordErrorKey({}, undefined)).toBe('common.mutationError')
	})
})

describe('shouldOfferResetPasswordRecovery', () => {
	// Review finding, round 2: an expired or already-used link (Story 12) must
	// not be a dead end — both cases should offer a way back to /login.
	it('offers recovery when there is no token in the URL at all', () => {
		expect(shouldOfferResetPasswordRecovery(false, undefined)).toBe(true)
	})

	it('offers recovery when the server rejects the token as invalid', () => {
		expect(shouldOfferResetPasswordRecovery(true, 'INVALID_TOKEN')).toBe(true)
	})

	it('does not offer recovery for an unrelated server error, like a too-short password', () => {
		expect(shouldOfferResetPasswordRecovery(true, 'PASSWORD_TOO_SHORT')).toBe(false)
	})

	it('does not offer recovery when there is a token and no error yet', () => {
		expect(shouldOfferResetPasswordRecovery(true, undefined)).toBe(false)
	})
})
