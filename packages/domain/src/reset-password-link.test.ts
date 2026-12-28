// RESET_PASSWORD_PATH must be served by the universal-link nginx config and
// claimed by the iOS association file, or the reset link opens nothing. Same file reads
// as auth.test.ts does for FIELD_APP_INSTALL_PATH.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { RESET_PASSWORD_PATH, RESET_PASSWORD_UNIVERSAL_LINK, UNIVERSAL_LINK_DOMAIN } from './auth'

const ROOT = join(__dirname, '../../..')

describe('RESET_PASSWORD_PATH', () => {
	it('is on the verified domain', () => {
		expect(RESET_PASSWORD_UNIVERSAL_LINK).toBe(`https://${UNIVERSAL_LINK_DOMAIN}/reset-password`)
	})

	it('is served by infra/k8s/universal-link.yaml', () => {
		const manifest = readFileSync(join(ROOT, 'infra/k8s/universal-link.yaml'), 'utf-8')
		expect(manifest).toContain(`location = ${RESET_PASSWORD_PATH} {`)
		expect(manifest).toContain('alias /data/reset-password.html;')
	})

	it('is claimed by the iOS association file, with and without a query', () => {
		const aasaPath = join(ROOT, 'universal-link/.well-known/apple-app-site-association')
		const aasa = JSON.parse(readFileSync(aasaPath, 'utf-8')) as {
			applinks: { details: Array<{ paths: Array<string> }> }
		}
		const paths = aasa.applinks.details.flatMap((detail) => detail.paths)
		expect(paths).toEqual(expect.arrayContaining([RESET_PASSWORD_PATH, `${RESET_PASSWORD_PATH}?*`]))
	})
})
