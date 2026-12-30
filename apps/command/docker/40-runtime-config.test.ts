import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const script = join(__dirname, '40-runtime-config.sh')

function run(env: Record<string, string>) {
	const dir = mkdtempSync(join(tmpdir(), 'navis-config-'))
	const file = join(dir, 'config.js')
	execFileSync('sh', [script], {
		env: { PATH: process.env.PATH ?? '', FAUFIL_CONFIG_FILE: file, ...env },
	})
	const sandbox: { __NAVIS_CONFIG__?: Record<string, string> } = {}
	new Function('window', readFileSync(file, 'utf8'))(sandbox)
	return sandbox.__NAVIS_CONFIG__
}

describe('40-runtime-config.sh', () => {
	it('gives two launches of the same image two different API addresses', () => {
		expect(run({ FAUFIL_API_URL: 'https://api.a.example' })?.apiUrl).toBe('https://api.a.example')
		expect(run({ FAUFIL_API_URL: 'https://api.b.example' })?.apiUrl).toBe('https://api.b.example')
	})

	it('writes the map style, the relief and the audience settings, and leaves unset values empty', () => {
		const style = 'https://t.example/style.json'
		const relief = 'https://t.example/data/relief/{z}/{x}/{y}.webp'
		const env = { FAUFIL_MAP_STYLE_URL: style, FAUFIL_TERRAIN_URL: relief }
		expect(run({ ...env, FAUFIL_ANALYTICS_URL: 'https://s.example' })).toEqual({
			...{ apiUrl: '', mapStyleUrl: style, terrainUrl: relief },
			...{ analyticsUrl: 'https://s.example', analyticsSiteId: '' },
		})
	})

	it('escapes quotes and backslashes', () => {
		expect(run({ FAUFIL_API_URL: 'https://a.example/"x\\y' })?.apiUrl).toBe(
			'https://a.example/"x\\y',
		)
	})
})
