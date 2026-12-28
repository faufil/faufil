// FIELD_APP_INSTALL_PATH and infra/k8s/universal-link.yaml's set of
// served `location` blocks are two independently-maintained sources that had
// already drifted once in production (App PC's old hardcoded
// `FIELD_APP_DOWNLOAD_URL` pointed at the bare domain, which the nginx config's
// `location / { return 404; }` catch-all had never served). A comment alone
// protects only the reader who opens the file — this is the executable guard,
// same idiom as apps/api/src/deployment-replicas.test.ts's manifest read.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { FIELD_APP_INSTALL_PATH, UNIVERSAL_LINK_DOMAIN, buildFieldAppInstallUrl } from './auth'

const UNIVERSAL_LINK_MANIFEST_PATH = join(__dirname, '../../../infra/k8s/universal-link.yaml')

function readServedPaths(): Array<string> {
	const manifest = readFileSync(UNIVERSAL_LINK_MANIFEST_PATH, 'utf-8')
	const matches = manifest.matchAll(/location = (\/[a-zA-Z0-9_.-]*)\s*{/g)
	const paths = [...matches].map((match) => match[1] as string)
	if (paths.length === 0) {
		throw new Error(
			`No "location = <path> {" blocks found in ${UNIVERSAL_LINK_MANIFEST_PATH} — has the nginx config been rewritten?`,
		)
	}
	return paths
}

describe('FIELD_APP_INSTALL_PATH stays in sync with infra/k8s/universal-link.yaml', () => {
	it('is one of the paths the universal-link nginx config actually serves', () => {
		expect(readServedPaths()).toContain(FIELD_APP_INSTALL_PATH)
	})

	it('buildFieldAppInstallUrl resolves to https://<UNIVERSAL_LINK_DOMAIN><FIELD_APP_INSTALL_PATH>', () => {
		expect(buildFieldAppInstallUrl()).toBe(
			`https://${UNIVERSAL_LINK_DOMAIN}${FIELD_APP_INSTALL_PATH}`,
		)
	})
})
