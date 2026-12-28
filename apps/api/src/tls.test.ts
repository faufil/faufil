import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { TLS_CERT_PATH_ENV, TLS_KEY_PATH_ENV, loadTlsCredentials } from './tls'

describe('loadTlsCredentials', () => {
	let dir: string

	beforeEach(() => {
		dir = mkdtempSync(join(tmpdir(), 'navis-api-tls-test-'))
	})

	afterEach(() => {
		rmSync(dir, { recursive: true, force: true })
	})

	it('returns undefined when neither env var is set — plain HTTP/1.1 stays the default', () => {
		expect(loadTlsCredentials({})).toBeUndefined()
	})

	it('reads key/cert file contents when both env vars point to existing files', () => {
		const keyPath = join(dir, 'localhost-key.pem')
		const certPath = join(dir, 'localhost.pem')
		writeFileSync(keyPath, 'fake-key-contents')
		writeFileSync(certPath, 'fake-cert-contents')

		const result = loadTlsCredentials({
			[TLS_KEY_PATH_ENV]: keyPath,
			[TLS_CERT_PATH_ENV]: certPath,
		})

		expect(result?.key.toString()).toBe('fake-key-contents')
		expect(result?.cert.toString()).toBe('fake-cert-contents')
	})

	it('throws when only the key path is set', () => {
		expect(() => loadTlsCredentials({ [TLS_KEY_PATH_ENV]: join(dir, 'key.pem') })).toThrow(
			/must both be set/,
		)
	})

	it('throws when only the cert path is set', () => {
		expect(() => loadTlsCredentials({ [TLS_CERT_PATH_ENV]: join(dir, 'cert.pem') })).toThrow(
			/must both be set/,
		)
	})

	it('throws when both are set but a file is missing — a misconfiguration, not the absent-cert case', () => {
		const certPath = join(dir, 'localhost.pem')
		writeFileSync(certPath, 'fake-cert-contents')

		expect(() =>
			loadTlsCredentials({
				[TLS_KEY_PATH_ENV]: join(dir, 'does-not-exist-key.pem'),
				[TLS_CERT_PATH_ENV]: certPath,
			}),
		).toThrow(/missing file/)
	})
})
