import { randomBytes } from 'node:crypto'

import { afterEach, describe, expect, it } from 'vitest'

import { canStoreSecrets, openSecret, sealSecret } from './secret-box'

const KEY = randomBytes(32).toString('base64')
const previous = process.env.DATA_ENCRYPTION_KEY

afterEach(() => {
	process.env.DATA_ENCRYPTION_KEY = previous ?? ''
})

describe('secret-box', () => {
	it('opens what it sealed, and the stored text does not contain the secret', () => {
		process.env.DATA_ENCRYPTION_KEY = KEY
		const secret = Uint8Array.from(randomBytes(16))
		const stored = sealSecret(secret)
		expect(stored.startsWith('v1:')).toBe(true)
		expect(stored).not.toContain(Buffer.from(secret).toString('base64url'))
		expect(openSecret(stored)).toEqual(secret)
	})

	it('refuses an altered value and another key', () => {
		process.env.DATA_ENCRYPTION_KEY = KEY
		const stored = sealSecret(Uint8Array.from([1, 2, 3]))
		const parts = stored.split(':')
		const sealed = Buffer.from(parts[3] ?? '', 'base64url')
		sealed[0] = (sealed[0] ?? 0) ^ 1
		const altered = [...parts.slice(0, 3), sealed.toString('base64url')].join(':')
		expect(openSecret(altered)).toBeNull()
		process.env.DATA_ENCRYPTION_KEY = randomBytes(32).toString('base64')
		expect(openSecret(stored)).toBeNull()
	})

	it('has nothing to seal with without the key', () => {
		process.env.DATA_ENCRYPTION_KEY = ''
		expect(canStoreSecrets()).toBe(false)
		expect(() => sealSecret(Uint8Array.from([1]))).toThrow()
	})
})
