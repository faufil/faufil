// The sentences a refusal without a message gets; the FORBIDDEN one, which looks
// up the Agent's Roles, is covered in mcp-tools.integration.test.ts.
import { describe, expect, it } from 'vitest'

import { refusalText } from './refusal-text'
import type { AgentSession } from './seam'

const session = {} as AgentSession

describe('refusalText', () => {
	it('keeps the message a procedure gave', async () => {
		const refusal = { code: 'FORBIDDEN', message: 'Operation is archived' }
		expect(await refusalText(session, refusal, {})).toBe('Operation is archived')
	})

	it('says a NOT_FOUND object does not exist or is not visible', async () => {
		for (const message of ['', 'NOT_FOUND']) {
			expect(await refusalText(session, { code: 'NOT_FOUND', message }, { id: 'x' })).toBe(
				'This object does not exist or is not visible to you.',
			)
		}
	})
})
