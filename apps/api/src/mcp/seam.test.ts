// The MCP module has no read or write path of its own: only the seam may import
// the database or the router. Everything else in the folder goes through the seam.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { presentedAgentKey } from './seam'

const FORBIDDEN = [
	/@faufil\/db/,
	/\bappRouter\b/,
	/createCallerFactory/,
	/from '\.\.\/api-key-context'/,
]

describe('MCP seam', () => {
	it('keeps `@faufil/db` and `appRouter` out of every MCP file but seam.ts', () => {
		const files = readdirSync(__dirname).filter(
			(name) => name.endsWith('.ts') && name !== 'seam.ts' && !name.includes('.test.'),
		)
		expect(files).toContain('tools.ts')
		for (const file of files) {
			const source = readFileSync(join(__dirname, file), 'utf8')
			for (const pattern of FORBIDDEN) expect(source, `${file} ${pattern}`).not.toMatch(pattern)
		}
	})

	it('reads the key from Bearer or x-api-key only', () => {
		expect(presentedAgentKey(new Headers({ authorization: 'Bearer nvk_a' }))).toBe('nvk_a')
		expect(presentedAgentKey(new Headers({ authorization: 'bearer  nvk_a ' }))).toBe('nvk_a')
		expect(presentedAgentKey(new Headers({ 'x-api-key': 'nvk_b' }))).toBe('nvk_b')
		expect(presentedAgentKey(new Headers({ authorization: 'Basic abc' }))).toBeNull()
		expect(presentedAgentKey(new Headers())).toBeNull()
	})
})
