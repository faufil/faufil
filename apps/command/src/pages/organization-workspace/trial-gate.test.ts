import { describe, expect, it } from 'vitest'

import type { OperationRowAccess } from './operation-access'
import { trialBlockerFor } from './trial-gate'

// The Operation that blocks a new one at the trial Tier, and the caller's rights.
const open = { id: 'open', status: 'ACTIVE' }
const closed = { id: 'closed', status: 'CLOSED' }
const roleIs = (myRole?: OperationRowAccess['myRole']) => (): OperationRowAccess => ({
	access: myRole ? 'open' : 'join',
	myRole,
	organizationId: 'o',
})

describe('trialBlockerFor', () => {
	it('names the Operation not closed yet, with its Admin rights', () => {
		expect(trialBlockerFor([closed, open] as never, roleIs('ADMIN'))).toEqual({
			operation: open,
			isOperationAdmin: true,
			canOpen: true,
		})
	})

	it('lets a member open it without closing it, and a non-member do neither', () => {
		expect(trialBlockerFor([open] as never, roleIs('MEMBER'))).toMatchObject({
			isOperationAdmin: false,
			canOpen: true,
		})
		expect(trialBlockerFor([open] as never, roleIs())).toMatchObject({
			isOperationAdmin: false,
			canOpen: false,
		})
	})

	it('blocks nothing once every Operation is closed', () => {
		expect(trialBlockerFor([closed] as never, roleIs('ADMIN'))).toBeNull()
		expect(trialBlockerFor(undefined, roleIs('ADMIN'))).toBeNull()
	})
})
