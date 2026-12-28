import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { NGINX_CONF, NGINX_REDIRECTS, resolveNginxRedirect } from './nginx-redirects'
import { DOCS_ROOT, servedUrls } from './served-urls'

describe('redirections de nginx.conf', () => {
	it('chaque `return 301` est lu par ces tests', () => {
		expect(NGINX_REDIRECTS.length).toBe(NGINX_CONF.match(/^\s*return 301 /gm)?.length ?? 0)
	})

	it('le routage passe dans Pilotage, le reste dans /app-coordination', () => {
		expect(resolveNginxRedirect('/app-pc/routage')).toBe('/pilotage/routage')
		expect(resolveNginxRedirect('/en/app-pc/routage/')).toBe('/en/pilotage/routage')
		expect(resolveNginxRedirect('/app-pc')).toBe('/app-coordination')
		expect(resolveNginxRedirect('/app-pc/balises')).toBe('/app-coordination/balises')
		expect(resolveNginxRedirect('/en/app-pc/agents')).toBe('/en/app-coordination/agents')
		expect(resolveNginxRedirect('/app-pcx')).toBe('/app-pcx')
	})

	it('aucune page servie n’est redirigée', () => {
		expect(servedUrls().filter((url) => resolveNginxRedirect(url) !== url)).toEqual([])
	})
})

// The App Coordination opens these pages from its help icon and its "En savoir plus" links.
function commandAppLinks(): string[] {
	const source = readFileSync(
		join(DOCS_ROOT, '..', 'command', 'src', 'lib', 'docs-links.ts'),
		'utf8',
	)
	return [...source.matchAll(/\$\{DOCS_BASE_URL\}(\/[^`#]*)/g)].map(([, path]) => path)
}

describe('liens de l’App Coordination vers la doc', () => {
	it('chacun mène à une page servie, sans redirection', () => {
		const served = new Set(servedUrls())
		const links = commandAppLinks()
		expect(links.length).toBeGreaterThan(0)
		expect(links.filter((url) => !served.has(url) || resolveNginxRedirect(url) !== url)).toEqual([])
	})
})
