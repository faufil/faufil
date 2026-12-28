// Refait toutes les captures de l'App Coordination. Usage : node capture-coordination.mjs [dossier] [filtre]
import { mkdirSync } from 'node:fs'
import { ALERT, ASSETS, DOMAIN, PASSWORD, STYLE, THREAD, VIEWS } from './scene.mjs'
import { login, q, sql } from './lib.mjs'
import { browser, etat, opUrl, session, settle, t } from './pw.mjs'

const OUT = process.argv[2] ?? 'sortie/coordination'
const only = process.argv[3]
mkdirSync(OUT, { recursive: true })
const LARGE = VIEWS.large
// Les connexions de ce script n'ont rien à faire dans le Journal de la scène.
const tidy = () => sql(`delete from log_entries where operation_id = ${q(etat.op)} and content like 'Connexion de %';`)

const EXPAND = t('workspace.equipes.expandCrew')
const SHOTS = {
	'01-coordination': { tab: 'equipes', view: LARGE, style: STYLE },
	'01b-coordination-fond-sobre': { tab: 'equipes', view: LARGE },
	'02-coordination-plan-ign': { tab: 'equipes', view: LARGE, style: 'ign-plan' },
	'03-coordination-photo-aerienne': { tab: 'equipes', view: LARGE, style: 'ign-ortho', act: async (p) => { await p.waitForTimeout(8000); await p.reload(); await p.waitForTimeout(8000) } },
	'04-coordination-compacte': { tab: 'equipes', view: LARGE, storage: { 'faufil-coordination-compact': 'true' } },
	'05-intervention-de-pres': { tab: 'equipes', view: VIEWS.pres, style: 'ign-plan' },
	'06-routage': { tab: 'routing', view: LARGE, style: STYLE },
	'07-nouveau-routage': { tab: 'routing', view: LARGE, act: async (p) => {
		await p.getByRole('button', { name: t('workspace.routing.newRouting') }).click()
		await p.waitForTimeout(800)
	} },
	'07b-apercu-de-la-repartition': { tab: 'routing', view: LARGE, act: async (p) => {
		await p.getByRole('button', { name: t('workspace.routing.newRouting') }).click()
		await p.getByRole('button', { name: t('workspace.routing.distribution.propose') }).click()
		await p.waitForTimeout(6000)
	} },
	'17-calque-selon-attribut': { tab: 'calques', view: LARGE, act: async (p) => { await p.getByRole('checkbox', { name: 'Réserves d’eau' }).first().click(); await p.waitForTimeout(1500) } },
	'08-messages': { tab: 'messages', view: VIEWS.messages, storage: { 'faufil-messages-conversation-width': '520', 'faufil-rail-expanded': 'false' }, act: (p) => p.getByText(THREAD, { exact: true }).first().click() },
	'09-journal': { tab: 'journal', view: LARGE },
	'10-points': { tab: 'poi', view: LARGE },
	'11-calques': { tab: 'calques', view: LARGE },
	'12-rejeu': { tab: 'timeTravel', view: LARGE, style: STYLE, act: async (p) => {
		const track = await p.getByRole('slider').boundingBox()
		await p.mouse.click(track.x + track.width * 0.62, track.y + track.height / 2)
		await p.waitForTimeout(2500)
	} },
	'16-equipage': { tab: 'equipes', view: LARGE, style: STYLE, act: async (p) => { for (let i = 0; i < 3; i++) { await p.getByRole('button', { name: EXPAND }).nth(i).click(); await p.waitForTimeout(200) } } },
	'13-parametres': { tab: 'parametres', view: LARGE },
	'14-coordination-sombre': { tab: 'equipes', view: LARGE, style: 'dark', storage: { 'faufil-theme': 'dark' } },
}
const page = async (o) => session({ style: 'positron', ...o })
const names = Object.keys(SHOTS).filter((n) => !only || n.includes(only))
// Les étiquettes de la carte se replacent un moment après les données.
async function take(name) {
	const { tab, view, act, ...o } = SHOTS[name]
	const p = await page(o)
	try {
		await p.goto(opUrl(tab === 'journal' ? 'equipes' : tab, view))
		await settle(p)
		if (tab === 'journal') { await p.waitForTimeout(1500); tidy(); await p.getByRole('button', { name: t('workspace.tabs.journal') }).first().click(); await settle(p) }
		if (act) { await act(p); await settle(p, 1200) }
		await p.mouse.move(700, 80)
		await p.waitForTimeout(1500)
		await p.screenshot({ path: `${OUT}/${name}.png` })
		console.log('ok', name)
	} catch (e) { console.log('RATÉ', name, e.message.split('\n')[0]); await p.screenshot({ path: `${OUT}/${name}-rate.png` }) }
	await p.context().close()
}
for (let i = 0; i < names.length; i += 3) await Promise.all(names.slice(i, i + 3).map(take))

if (!only || '15-alerte'.includes(only)) {
	const target = etat.asset[ALERT.asset], outing = `operation_id = ${q(etat.op)} and asset_id = ${q(target)}`
	if (ALERT.kind === 'sos') {
		await (await login(`${ASSETS[ALERT.asset].crew[0]}@${DOMAIN}`, PASSWORD)).post('alert.raiseSos', { operationId: etat.op })
		sql(`update alerts set opened_at = now() - interval '40 seconds' where ${outing};`)
	} else {
		// Check-in manqué : l'échéance passe dans le passé, le serveur lève l'alerte à sa ronde (une par minute).
		sql(`update solo_outings set next_check_in_due_at = now() - make_interval(mins => grace_minutes + 1) where ${outing};`)
		for (let i = 0; i < 80 && !sql(`select 1 from alerts where ${outing};`); i++) await new Promise((r) => setTimeout(r, 1000))
	}
	SHOTS['15-alerte'] = { tab: 'equipes', view: LARGE, style: STYLE }
	await take('15-alerte')
	// La scène revient à son état d'avant.
	if (ALERT.kind !== 'sos') sql(`update solo_outings set next_check_in_due_at = now() + interval '20 minutes' where ${outing};`)
	sql(`delete from alerts where ${outing}; delete from log_entries where operation_id = ${q(etat.op)} and target_id = ${q(target)} and code = 'ALERT_RAISED';`)
}
tidy()
await browser.close()
