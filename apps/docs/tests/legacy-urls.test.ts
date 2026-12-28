import { describe, expect, it } from 'vitest'
import { resolveNginxRedirect } from './nginx-redirects'
import { servedUrls } from './served-urls'

// Public addresses of the site before the per-feature rework. A moved page keeps
// its address with `slug`, a merged page answers from `src/pages`, a renamed folder
// is redirected by nginx. No redirect plugin.
const LEGACY_URLS = [
	'/',
	'/demarrage-rapide',
	'/app-pc',
	'/app-pc/administration',
	'/app-pc/agents',
	'/app-pc/apres-operation',
	'/app-pc/balises',
	'/app-pc/connexion',
	'/app-pc/depannage',
	'/app-pc/pilotage-temps-reel',
	'/app-pc/routage',
	'/app-terrain',
	'/app-terrain/connexion',
	'/app-terrain/depannage',
	'/app-terrain/installation/android',
	'/app-terrain/installation/ios',
	'/app-terrain/notifications',
	'/app-terrain/suivi-position',
	'/app-terrain/utilisation',
	'/category/app-coordination',
	'/category/app-terrain',
	'/category/concepts',
	'/category/ressources',
	'/concepts/roles-visibilite',
	'/concepts/vocabulaire',
	'/ressources/faq',
	'/ressources/glossaire',
	'/ressources/securite-confidentialite',
]

describe('adresses publiques d’avant la refonte', () => {
	it('chacune répond encore, directement ou par une seule redirection nginx', () => {
		const served = new Set(servedUrls())
		expect(LEGACY_URLS.filter((url) => !served.has(resolveNginxRedirect(url)))).toEqual([])
	})

	it('en anglais, la redirection garde /en', () => {
		const served = new Set(servedUrls())
		const lost = LEGACY_URLS.filter((url) => url !== '/').filter((url) => {
			const target = resolveNginxRedirect(`/en${url}`)
			return !target.startsWith('/en/') || !served.has(target.slice('/en'.length))
		})
		expect(lost).toEqual([])
	})

	it('aucune adresse n’est servie deux fois', () => {
		const seen = servedUrls()
		expect(seen.filter((url, i) => seen.indexOf(url) !== i)).toEqual([])
	})
})
