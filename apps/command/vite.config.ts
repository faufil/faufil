import fs from 'node:fs'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Optional local HTTPS (mkcert) — same key/cert pair generated for
// apps/api, one per app so each stays self-contained. Required, not
// cosmetic, once apps/api runs over HTTPS: Chrome's schemeful-same-site
// cookie rules treat http:// and https:// as different sites even on the
// same hostname/port pair, so a plain-HTTP Vite dev server cannot send the
// Better Auth session cookie on cross-origin requests to an HTTPS API —
// get-session/tRPC calls silently look "logged out" instead of erroring.
// Falls back to plain HTTP when the cert files are absent, same
// opt-in/no-setup-required pattern as apps/api's own tls.ts.
const keyPath = path.resolve(__dirname, 'certs/localhost-key.pem')
const certPath = path.resolve(__dirname, 'certs/localhost.pem')
const hasCert = fs.existsSync(keyPath) && fs.existsSync(certPath)

// https://vite.dev/config/
export default defineConfig({
	plugins: [react(), tailwindcss()],
	resolve: {
		alias: {
			'@': path.resolve(__dirname, './src'),
		},
	},
	server: hasCert
		? { https: { key: fs.readFileSync(keyPath), cert: fs.readFileSync(certPath) } }
		: undefined,
})
