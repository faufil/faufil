import { afterEach, describe, expect, it, vi } from 'vitest'

import { getDeploymentMode, isCloud, isSelfHosted } from './deployment-mode'

afterEach(() => {
	vi.unstubAllEnvs()
})

describe('deployment mode', () => {
	it('defaults to self-hosted when the env var is unset (safe-by-default)', () => {
		vi.stubEnv('FAUFIL_DEPLOYMENT_MODE', undefined)
		expect(getDeploymentMode()).toBe('self-hosted')
		expect(isSelfHosted()).toBe(true)
		expect(isCloud()).toBe(false)
	})

	it('is cloud only for the exact value "cloud"', () => {
		vi.stubEnv('FAUFIL_DEPLOYMENT_MODE', 'cloud')
		expect(getDeploymentMode()).toBe('cloud')
		expect(isCloud()).toBe(true)
		expect(isSelfHosted()).toBe(false)
	})

	it('treats any other value as self-hosted (never accidentally cloud)', () => {
		for (const value of ['self-hosted', 'SELF-HOSTED', 'Cloud', 'prod', '']) {
			vi.stubEnv('FAUFIL_DEPLOYMENT_MODE', value)
			expect(getDeploymentMode()).toBe('self-hosted')
		}
	})
})
