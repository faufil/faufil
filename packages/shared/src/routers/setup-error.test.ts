import { describe, expect, it } from 'vitest'

import { toSetupError } from './setup-error'

const authError = (code: string) => Object.assign(new Error(code), { body: { code } })

describe('toSetupError', () => {
	it.each([
		['USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL', 'EMAIL_TAKEN'],
		['USER_ALREADY_EXISTS', 'EMAIL_TAKEN'],
		['ORGANIZATION_ALREADY_EXISTS', 'TAG_TAKEN'],
		['ORGANIZATION_SLUG_ALREADY_TAKEN', 'TAG_TAKEN'],
	])('turns %s into a CONFLICT the client can read', (code, message) => {
		expect(toSetupError(authError(code))).toMatchObject({ code: 'CONFLICT', message })
	})

	it('leaves any other error untouched', () => {
		const error = new Error('database down')
		expect(toSetupError(error)).toBe(error)
	})
})
