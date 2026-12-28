import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { API, REPO, WEB } from './lib.mjs'
import { DESK, DOMAIN, ETAT, PASSWORD } from './scene.mjs'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright')
export const etat = JSON.parse(readFileSync(ETAT))
export const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined })
/** Langue de l'interface : LANGUE=en pour l'anglais. Les textes de la scène restent en français. */
export const LANGUE = process.env.LANGUE ?? 'fr'
const textes = JSON.parse(readFileSync(join(REPO, `packages/i18n/src/locales/${LANGUE}.json`)))
/** Le texte de l'app pour une clé : un bouton renommé reste trouvé, une clé retirée arrête la prise. */
export function t(cle, vars = {}) {
	const texte = cle.split('.').reduce((o, k) => o?.[k], textes)
	if (typeof texte !== 'string') throw new Error(`texte absent : ${cle}`)
	return texte.replace(/{{(\w+)}}/g, (_, k) => vars[k] ?? '')
}
/** `connexion` : état d'une session déjà ouverte, ou null pour rester déconnecté. */
export async function session({ who = DESK[0], width = 1440, height = 900, scale = 2, locale = LANGUE === 'en' ? 'en-GB' : 'fr-FR', style, storage, clock, connexion } = {}) {
	const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, locale, timezoneId: process.env.FUSEAU ?? 'Europe/Paris', ignoreHTTPSErrors: true, ...(connexion && { storageState: connexion }) })
	if (connexion === undefined) {
		const r = await ctx.request.post(`${API}/api/auth/sign-in/email`, { headers: { origin: WEB }, data: { email: `${who}@${DOMAIN}`, password: PASSWORD } })
		if (!r.ok()) throw new Error(await r.text())
	}
	const prefs = { 'faufil-language': LANGUE, 'faufil-route-suggestion-notice-acknowledged': 'true', 'faufil-map-trail-window': '120', ...(style && { 'faufil-map-style': style }), ...storage }
	await ctx.addInitScript((p) => { for (const [k, v] of Object.entries(p)) localStorage.setItem(k, v) }, prefs)
	// L'attribution d'OpenFreeMap s'affiche en balises brutes (défaut connu de l'app) : le même texte, sans les balises.
	await ctx.addInitScript(() => setInterval(() => {
		for (const el of document.querySelectorAll('div, span, p')) for (const n of el.childNodes) {
			if (n.nodeType === 3 && /<\/?a\b|&copy;/.test(n.data)) n.data = n.data.replace(/<[^>]*>/g, '').replace(/&copy;/g, '©')
		}
	}, 200))
	const page = await ctx.newPage()
	if (clock) await page.clock.install()
	page.setDefaultTimeout(15000)
	return page
}
export const opUrl = (tab, view = '') => `${WEB}/operations/${etat.op}/${tab}${view ? `?${view}` : ''}`
export async function settle(page, ms = 1500) {
	await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {})
	await page.waitForTimeout(ms)
}

