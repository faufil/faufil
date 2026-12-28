// Optional local-dev HTTPS/HTTP2 support — lets apps/api's dev server
// multiplex several App PC tabs' realtime.subscribe SSE connections over one
// HTTP/2 connection instead of hitting Chrome's 6-connections-per-origin HTTP/1.1 cap.
// Browsers only ever negotiate HTTP/2 over TLS, so this requires a locally-trusted cert
// (mkcert, see README's "HTTPS/HTTP2 en local"). Absent both env vars, callers get
// `undefined` and index.ts falls back to plain HTTP/1.1 — the unchanged default no
// contributor is forced to opt into.

import { existsSync, readFileSync } from 'node:fs'
import { serverConfig } from '@faufil/domain'

export const TLS_KEY_PATH_ENV = 'API_TLS_KEY_PATH'
export const TLS_CERT_PATH_ENV = 'API_TLS_CERT_PATH'

export type TlsCredentials = {
	key: Buffer
	cert: Buffer
}

export function loadTlsCredentials(
	env: NodeJS.ProcessEnv = process.env,
): TlsCredentials | undefined {
	const { keyPath, certPath } = serverConfig(env).tls

	if (!keyPath && !certPath) {
		return undefined
	}

	if (!keyPath || !certPath) {
		throw new Error(
			`${TLS_KEY_PATH_ENV} and ${TLS_CERT_PATH_ENV} must both be set to enable HTTPS/HTTP2 — only one was provided. Unset both to fall back to plain HTTP/1.1.`,
		)
	}

	if (!existsSync(keyPath) || !existsSync(certPath)) {
		throw new Error(
			`${TLS_KEY_PATH_ENV}/${TLS_CERT_PATH_ENV} are set but point to a missing file (key: ${keyPath}, cert: ${certPath}). Generate them with mkcert — see README's "HTTPS/HTTP2 en local" — or unset both env vars to fall back to plain HTTP/1.1.`,
		)
	}

	return {
		key: readFileSync(keyPath),
		cert: readFileSync(certPath),
	}
}
