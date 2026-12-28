import { readFileSync } from 'node:fs'
import { SERVER_VARS, renderEnvExample } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

// `.env.example` is generated from the server config declarations; this is the CI
// guard that fails when someone edits one without regenerating the other.
describe('apps/api/.env.example', () => {
	it('matches the server config declarations', () => {
		const committed = readFileSync(new URL('../.env.example', import.meta.url), 'utf8')
		expect(
			committed,
			'stale: run `pnpm --filter @faufil/api env:generate` and commit the result',
		).toBe(renderEnvExample())
	})
})

describe('turbo.json globalPassThroughEnv', () => {
	it('only forwards variables the config declares (plus tooling ones)', () => {
		const raw = readFileSync(new URL('../../../turbo.json', import.meta.url), 'utf8')
		// turbo.json is JSONC: strip whole-line comments before parsing.
		const turbo = JSON.parse(raw.replace(/^\s*\/\/.*$/gm, '')) as {
			globalPassThroughEnv: string[]
		}
		const declared = new Set<string>(SERVER_VARS.map((v) => v.name))
		const tooling = new Set(['CI', 'NAVIS_TEST_PROCESSES', 'VITE_API_URL'])
		const unknown = turbo.globalPassThroughEnv.filter((n) => !declared.has(n) && !tooling.has(n))
		expect(unknown).toEqual([])
	})
})
