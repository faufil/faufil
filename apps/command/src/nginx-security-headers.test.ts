import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

// Nginx drops every inherited add_header in a block that has its own, so a
// location with add_header that forgets the snippet loses nosniff, Referrer-Policy and the
// frame protection. scripts/nginx-headers.test.sh reads the headers on a real nginx; this
// keeps a later location from being added without the snippet.
const conf = readFileSync(path.join(__dirname, '../nginx.conf'), 'utf8')
const dockerfile = readFileSync(path.join(__dirname, '../Dockerfile'), 'utf8')
const INCLUDE = 'include /etc/nginx/snippets/security-headers.conf;'

function locationBlocks(): { head: string; body: string }[] {
	return [...conf.matchAll(/^\tlocation ([^{]+)\{\n([\s\S]*?)^\t\}/gm)].map((m) => ({
		head: (m[1] ?? '').trim(),
		body: m[2] ?? '',
	}))
}

describe('nginx.conf, protection headers', () => {
	it('includes the snippet in the server block and in every location with its own add_header', () => {
		const serverLevel = conf.slice(conf.indexOf('server {'), conf.indexOf('\tlocation'))
		expect(serverLevel).toContain(INCLUDE)
		const withHeaders = locationBlocks().filter((b) => b.body.includes('add_header'))
		expect(withHeaders.map((b) => b.head)).toContain('~* ^/oauth/consent/?$')
		for (const block of withHeaders) expect(block.body, block.head).toContain(INCLUDE)
	})

	it('copies the snippet where nginx.conf includes it', () => {
		expect(dockerfile).toContain(
			'COPY apps/command/nginx-security-headers.conf /etc/nginx/snippets/security-headers.conf',
		)
	})

	it('still serves the app on the consent page', () => {
		const consent = locationBlocks().find((b) => b.head === '~* ^/oauth/consent/?$')
		expect(consent?.body).toContain('try_files /index.html')
	})
})
