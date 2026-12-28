import { describe, expect, it } from 'vitest'
import { resolveApiUrl, resolveMapStyleUrl } from './runtime-config'

describe('runtime config', () => {
	it('prefers the container value over the build-time one', () => {
		expect(resolveApiUrl({ apiUrl: 'https://a.example' }, 'http://localhost:3002')).toBe(
			'https://a.example',
		)
		expect(resolveMapStyleUrl({ mapStyleUrl: 'https://t.example/s' }, 'https://x/y')).toBe(
			'https://t.example/s',
		)
	})

	it('falls back to the build-time value without a config file', () => {
		expect(resolveApiUrl(undefined, 'http://localhost:3002')).toBe('http://localhost:3002')
		expect(resolveApiUrl({}, 'http://localhost:3002')).toBe('http://localhost:3002')
		expect(resolveMapStyleUrl(undefined, undefined)).toBeUndefined()
	})

	it('treats blank runtime values as unset', () => {
		expect(resolveApiUrl({ apiUrl: '  ' }, 'http://localhost:3002')).toBe('http://localhost:3002')
		expect(resolveMapStyleUrl({ mapStyleUrl: '' }, 'https://x/y')).toBe('https://x/y')
	})
})
