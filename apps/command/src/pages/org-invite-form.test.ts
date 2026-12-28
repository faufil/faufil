import { describe, expect, it, vi } from 'vitest'

import { OrgInviteError } from '@/lib/org-invite-api'

import {
	arriveAfterOrgInviteClaim,
	orgInviteErrorKey,
	orgInviteFormSchema,
} from './org-invite-form'

const logo = new File(['x'], 'logo.png', { type: 'image/png' })

describe('arriveAfterOrgInviteClaim', () => {
	it('uploads the logo after sign-in, then saves it on the Organization', async () => {
		const saveLogo = vi.fn().mockResolvedValue({})
		const result = await arriveAfterOrgInviteClaim({
			signIn: async () => true,
			logo,
			uploadLogo: async () => 'https://api.example/api/uploads/files/a.webp',
			saveLogo,
		})
		expect(result).toBe('arrived')
		expect(saveLogo).toHaveBeenCalledWith('https://api.example/api/uploads/files/a.webp')
	})

	it('still arrives in the app when the upload fails', async () => {
		const saveLogo = vi.fn()
		const result = await arriveAfterOrgInviteClaim({
			signIn: async () => true,
			logo,
			uploadLogo: () => Promise.reject(new Error('FILE_TOO_LARGE')),
			saveLogo,
		})
		expect(result).toBe('arrivedWithoutLogo')
		expect(saveLogo).not.toHaveBeenCalled()
	})

	it('still arrives in the app when saving the logo fails', async () => {
		const result = await arriveAfterOrgInviteClaim({
			signIn: async () => true,
			logo,
			uploadLogo: async () => 'url',
			saveLogo: () => Promise.reject(new Error('FORBIDDEN')),
		})
		expect(result).toBe('arrivedWithoutLogo')
	})

	it('sends nothing when sign-in fails, returned or thrown', async () => {
		const uploadLogo = vi.fn()
		const steps = { logo, uploadLogo, saveLogo: vi.fn() }
		expect(await arriveAfterOrgInviteClaim({ ...steps, signIn: async () => false })).toBe(
			'signInFailed',
		)
		expect(
			await arriveAfterOrgInviteClaim({ ...steps, signIn: () => Promise.reject(new Error()) }),
		).toBe('signInFailed')
		expect(uploadLogo).not.toHaveBeenCalled()
	})

	it('arrives without uploading anything when no logo was chosen', async () => {
		const uploadLogo = vi.fn()
		const result = await arriveAfterOrgInviteClaim({
			signIn: async () => true,
			logo: null,
			uploadLogo,
			saveLogo: vi.fn(),
		})
		expect(result).toBe('arrived')
		expect(uploadLogo).not.toHaveBeenCalled()
	})
})

describe('orgInviteFormSchema', () => {
	const valid = {
		organizationName: 'Association du Val',
		adminName: 'Jeanne',
		password: '12345678',
	}

	it('requires the consent on a trial invite only', () => {
		expect(orgInviteFormSchema(true).safeParse(valid).success).toBe(false)
		expect(orgInviteFormSchema(true).safeParse({ ...valid, trialConsent: true }).success).toBe(true)
		expect(orgInviteFormSchema(false).safeParse(valid).success).toBe(true)
	})

	it('carries an i18n key on every refusal, never an English message', () => {
		const result = orgInviteFormSchema(true).safeParse({
			organizationName: ' ',
			adminName: '',
			password: 'short',
			trialConsent: false,
		})
		expect(result.success).toBe(false)
		const messages = result.error?.issues.map((issue) => issue.message)
		expect(messages?.sort()).toEqual([
			'auth.passwordTooShort',
			'orgInvite.errorAdminNameRequired',
			'orgInvite.errorConsentRequired',
			'orgInvite.errorOrganizationNameRequired',
		])
	})
})

describe('orgInviteErrorKey', () => {
	it('names the consent refusal and falls back to the generic message', () => {
		expect(orgInviteErrorKey(new OrgInviteError('CONSENT_REQUIRED'))).toBe(
			'orgInvite.errorConsentRequired',
		)
		expect(orgInviteErrorKey(new OrgInviteError('PROVISION_FAILED'))).toBe('orgInvite.errorGeneric')
		expect(orgInviteErrorKey(new Error('boom'))).toBe('orgInvite.errorGeneric')
	})
})
