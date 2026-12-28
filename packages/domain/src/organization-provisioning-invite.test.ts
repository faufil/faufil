import { describe, expect, it } from 'vitest'

import { resolveOrganizationProvisioningInviteStatus } from './organization-provisioning-invite'

const NOW = new Date('2026-09-01T12:00:00Z')
const FUTURE = new Date('2026-09-15T12:00:00Z')
const PAST = new Date('2026-08-15T12:00:00Z')

describe('resolveOrganizationProvisioningInviteStatus', () => {
	it('is pending when unused, unrevoked and not yet expired', () => {
		expect(
			resolveOrganizationProvisioningInviteStatus(
				{ usedAt: null, revokedAt: null, expiresAt: FUTURE },
				NOW,
			),
		).toBe('pending')
	})

	it('is expired once expiresAt has passed', () => {
		expect(
			resolveOrganizationProvisioningInviteStatus(
				{ usedAt: null, revokedAt: null, expiresAt: PAST },
				NOW,
			),
		).toBe('expired')
	})

	it('is revoked once revokedAt is set, even before expiry', () => {
		expect(
			resolveOrganizationProvisioningInviteStatus(
				{ usedAt: null, revokedAt: NOW, expiresAt: FUTURE },
				NOW,
			),
		).toBe('revoked')
	})

	it('is used once usedAt is set, taking priority over revoked and expired', () => {
		expect(
			resolveOrganizationProvisioningInviteStatus(
				{ usedAt: NOW, revokedAt: null, expiresAt: FUTURE },
				NOW,
			),
		).toBe('used')
		expect(
			resolveOrganizationProvisioningInviteStatus(
				{ usedAt: NOW, revokedAt: NOW, expiresAt: PAST },
				NOW,
			),
		).toBe('used')
	})

	it('treats the exact expiry instant as already expired', () => {
		expect(
			resolveOrganizationProvisioningInviteStatus(
				{ usedAt: null, revokedAt: null, expiresAt: NOW },
				NOW,
			),
		).toBe('expired')
	})
})
