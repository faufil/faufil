import { describe, expect, it } from 'vitest'

import { shouldEnterWorkspace } from './workspace-context'

// `enterWorkspace` (OPERATION_PC_SESSION_STARTED) used to fire on every
// mount regardless of membership, producing a FORBIDDEN for an Organization
// Admin opening an Operation they aren't a member of — an expected outcome
// (`canSelfPromote`), not a failure, but main.tsx's global fallback toasted it
// anyway on every single visit.
describe('shouldEnterWorkspace', () => {
	it('holds off while membership is still loading, member or not', () => {
		expect(shouldEnterWorkspace(false, false)).toBe(false)
		expect(shouldEnterWorkspace(false, true)).toBe(false)
	})

	it('never fires for a confirmed non-member once membership resolves', () => {
		expect(shouldEnterWorkspace(true, false)).toBe(false)
	})

	it('fires once membership resolves and the caller is a member', () => {
		expect(shouldEnterWorkspace(true, true)).toBe(true)
	})
})
