// Une fonction, une image cadrée sur la fenêtre ou le panneau dont parle la doc.
// Usage : LANGUE=fr node capture-details.mjs [dossier] [filtre, expression régulière]
// À lancer après `seed.mjs` et `preparer-details.mjs`, `animate.mjs` en marche.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { ASSETS, DOMAIN, ETAT, PASSWORD, VIEWS } from './scene.mjs'
import { login, q, sql } from './lib.mjs'
import { rares } from './details-rares.mjs'
import { admin } from './details-admin.mjs'
import { LANGUE, browser, etat, opUrl, session, settle, t } from './pw.mjs'

const OUT = process.argv[2] ?? 'sortie/details'
const only = process.argv[3] ? new RegExp(process.argv[3]) : null
mkdirSync(OUT, { recursive: true })
const LARGE = VIEWS.large
const id = (k) => q(etat.asset[k])

// Repères d'écran
const button = (p, key, vars) => p.getByRole('button', { name: t(key, vars), exact: true }).first()
const item = (p, key) => p.getByRole('menuitem', { name: t(key), exact: true })
const row = (p, k) => p.locator(`[data-testid=asset-row][data-asset-id="${etat.asset[k]}"]`)
const dialog = (p) => p.getByRole('dialog').last()
const menu = (p) => p.locator('[role=menu]')
const openMenu = async (p, k) => { await row(p, k).hover(); await row(p, k).getByRole('button', { name: t('workspace.equipes.assetRowMenu', { name: ASSETS[k].name }) }).click(); await p.waitForTimeout(400) }
/** Un Moyen que `animate.mjs` laisse tranquille le temps d'une prise. */
const hold = (keys) => writeFileSync(ETAT, JSON.stringify({ ...JSON.parse(readFileSync(ETAT)), tenus: keys }, null, 1))
const lastSeen = (k, minutes) => sql(`update asset_positions set last_captured_at = now() - interval '${minutes} minutes' where asset_id = ${id(k)};
	update trackers set last_seen_at = now() - interval '${minutes} minutes' where asset_id = ${id(k)};`)
/** Aucun Check-in en retard ni Alerte ouverte : les prises durent plus longtemps que les échéances. */
const calm = () => sql(`update solo_outings set next_check_in_due_at = now() + interval '25 minutes' where operation_id = ${q(etat.op)} and ended_at is null;
	delete from alerts where operation_id = ${q(etat.op)};
	delete from log_entries where operation_id = ${q(etat.op)} and (code = 'ALERT_RAISED' or content like 'Connexion de %' or content like 'Lucie Ferrand %' or content in ('Nouveau point créé.', 'New point créé.'));`)

const CSV = 'Nom;Type;Équipe\nPatrouille Archiane;Patrouille à pied;Patrouilles\nPatrouille Pré Peyret;Patrouille à pied;Patrouilles\n4x4 Châtillon;4x4;Véhicules\n4x4 Die;4x4;Véhicules\nGuet du Claps;Guet;Guets\n'

const SHOTS = {
	'creer-un-moyen': { tab: 'parametres/moyens', act: async (p) => {
		await button(p, 'assets.create').click()
		await dialog(p).getByLabel(t('assets.name')).fill('Patrouille Archiane')
		await dialog(p).getByLabel(t('assets.type'), { exact: true }).selectOption({ label: 'Patrouille à pied' })
		await dialog(p).getByLabel(t('assets.team'), { exact: true }).selectOption({ label: 'Patrouilles' })
	}, frame: (p) => [dialog(p)] },
	'importer-des-moyens': { tab: 'parametres/moyens', act: async (p) => {
		await p.getByRole('button', { name: t('workspace.parametres.importAssets.addMany') }).click()
		await item(p, 'workspace.parametres.importAssets.fromFile').click()
		await dialog(p).locator('input[type=file]').setInputFiles({ name: 'moyens.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) })
	}, frame: (p) => [dialog(p)] },
	'reprendre-des-moyens': { tab: 'parametres/moyens', act: async (p) => {
		await p.getByRole('button', { name: t('workspace.parametres.importAssets.addMany') }).click()
		await item(p, 'workspace.parametres.importAssets.fromOperation').click()
	}, frame: (p) => [dialog(p)] },
	filtres: { act: async (p) => {
		await button(p, 'workspace.equipes.filters').click()
		await p.getByTestId('status-chip').nth(1).click()
	}, frame: (p) => [panel(p, 470)] },
	'ajouter-des-personnes': { act: (p) => button(p, 'workspace.addPeople.title').click(), frame: (p) => [dialog(p)] },
	'qr-code': { act: async (p) => { await button(p, 'workspace.addPeople.title').click(); await dialog(p).getByRole('button', { name: t('workspace.addPeople.qr') }).click(); await dialog(p).locator('img[src^="data:image"]').waitFor(); await p.waitForTimeout(500) }, frame: (p) => [dialog(p)] },
	'inviter-par-e-mail': { act: async (p) => { await button(p, 'workspace.addPeople.title').click(); await dialog(p).getByPlaceholder(t('workspace.addPeople.placeholder')).fill('lea.martin@example.org') }, frame: (p) => [dialog(p)] },
	'changer-de-statut': { act: async (p) => { await openMenu(p, 'romeyer'); await p.getByRole('menuitem', { name: t('workspace.equipes.status'), exact: true }).hover(); await p.waitForTimeout(700) }, frame: (p) => [row(p, 'romeyer'), menu(p).first(), menu(p).last()] },
	'sos-et-solo': { tab: 'parametres/securite', clip: { x: 462, y: 98, width: 816, height: 802 } },
	'fiche-poi': { tab: 'poi', act: async (p) => {
		const line = p.locator('.group\\/row').filter({ hasText: 'Chute de pierres' })
		await line.hover()
		await line.getByRole('button', { name: t('workspace.equipes.rowMenu') }).click()
		await item(p, 'common.edit').click()
		await p.waitForTimeout(600)
		await p.keyboard.press('End')
	}, frame: (p) => [dialog(p)] },
	'rejoindre-un-moyen': { act: async (p) => { await openMenu(p, 'vtt'); await item(p, 'workspace.equipes.sendToPoi').click(); await dialog(p).getByPlaceholder(t('workspace.equipes.poiPickerSearch')).fill('Laval') }, frame: (p) => [dialog(p)] },
	'depeche-en-cours': { act: (p) => openMenu(p, 'die'), frame: (p) => [row(p, 'die'), menu(p).first()] },
	'fiche-moyen': { act: async (p) => { await openMenu(p, 'die'); await item(p, 'workspace.assetSheet.open').click(); await p.waitForTimeout(2500) }, clip: { x: 224, y: 112, width: 896, height: 700 } },
	// Les suivantes changent l'état de la scène, l'une après l'autre.
	'creer-un-poi': { alone: true, tab: 'poi', act: async (p) => {
		await button(p, 'workspace.poi.point').click()
		await p.getByRole('menuitem', { name: 'Point d’eau' }).or(p.getByRole('menuitem', { name: "Point d'eau" })).first().click()
		await dialog(p).getByLabel(t('workspace.poi.name')).fill('Source du Rays')
	}, frame: (p) => [dialog(p)], after: () => sql(`delete from points_of_interest where operation_id = ${q(etat.op)} and name in ('Nouveau point', 'New point', 'Source du Rays');`) },
	participants: { alone: true, tab: 'parametres/participants', before: async (chief) => { if (!sql(`select 1 from operation_invitations where operation_id = ${q(etat.op)} and status = 'PENDING'`)) await chief.post('operationInvitation.create', { operationId: etat.op, email: 'camille.roux@example.org', role: 'MEMBER', organizationId: Object.values(etat.org)[0] }) }, clip: { x: 462, y: 98, width: 978, height: 560 } },
	'invitations-en-attente': { alone: true, tab: 'parametres/participants', act: (p) => p.getByRole('tab').nth(1).click(), clip: { x: 462, y: 98, width: 978, height: 560 } },
	'moyen-en-pause': { alone: true, before: async () => { hold(['vtt']); sql(`update assets set status_id = (select id from asset_status_definitions where operation_id = ${q(etat.op)} and code = 'unavailable') where id = ${id('vtt')};`) }, after: () => { sql(`update assets set status_id = (select id from asset_status_definitions where operation_id = ${q(etat.op)} and code = 'active') where id = ${id('vtt')};`); hold([]) }, frame: (p) => [row(p, 'chatillon'), row(p, 'drone')] },
	'dernier-contact': { alone: true, before: () => { hold(['chatillon', 'vtt']); lastSeen('chatillon', 18); lastSeen('vtt', 74) }, after: () => hold([]), frame: (p) => [row(p, 'die'), row(p, 'drone')] },
	'position-estimee': { alone: true, view: 'lat=44.7165&lon=5.4515&zoom=13.3', before: () => { hold(['laval', 'chatillon', 'caux']); lastSeen('laval', 7); lastSeen('chatillon', 4); lastSeen('caux', 14) }, after: () => hold([]), storage: { 'faufil-map-show-position-estimate': 'true' }, act: async (p) => { await p.waitForTimeout(5000); await p.mouse.move(1206, 312); await p.waitForTimeout(2500) }, clip: { x: 905, y: 235, width: 535, height: 265 } },
	'liste-des-alertes': { alone: true, before: async () => {
		sql(`update solo_outings set next_check_in_due_at = now() - make_interval(mins => grace_minutes + 1) where operation_id = ${q(etat.op)} and asset_id = ${id('caux')};`)
		for (let i = 0; i < 80 && !sql(`select 1 from alerts where asset_id = ${id('caux')};`); i++) await new Promise((r) => setTimeout(r, 1000))
	}, act: (p) => p.getByRole('button', { name: t('workspace.alerts.button') }).first().click(), frame: (p) => [p.getByRole('button', { name: t('workspace.alerts.button') }).first(), dialog(p)], after: calm },
	...rares({ button, item, row, dialog, menu, openMenu }),
	...admin({ button }),
}
/** Le haut du panneau de Pilotage, sur la hauteur donnée. */
const panel = (p, height) => ({ boundingBox: async () => { const b = await p.getByTestId('asset-row').first().boundingBox(); return { x: b.x - 14, y: 112, width: b.width + 28, height } } })

async function take(name) {
	const { tab = 'equipes', view = LARGE, url, act, frame, clip, before, after, pad = 20, ...o } = SHOTS[name]
	const chief = before && (await login(`claire@${DOMAIN}`, PASSWORD))
	if (before) await before(chief)
	const p = await session({ style: 'positron', ...o })
	try {
		await p.goto((await url?.(p)) ?? opUrl(tab, view))
		await settle(p)
		await act?.(p)
		await settle(p, 1200)
		let box = clip
		if (!box) {
			const boxes = (await Promise.all(frame(p).map((l) => l.boundingBox()))).filter(Boolean)
			if (!boxes.length) throw new Error('rien à cadrer')
			const x = Math.max(0, Math.min(...boxes.map((b) => b.x)) - pad), y = Math.max(0, Math.min(...boxes.map((b) => b.y)) - pad)
			box = { x, y, width: Math.min(1440, Math.max(...boxes.map((b) => b.x + b.width)) + pad) - x, height: Math.min(900, Math.max(...boxes.map((b) => b.y + b.height)) + pad) - y }
		}
		await p.screenshot({ path: `${OUT}/${name}.png`, clip: box })
		console.log('ok', LANGUE, name, Math.round(box.width), Math.round(box.height))
	} catch (e) { console.log('RATÉ', LANGUE, name, e.message.split('\n').slice(0, 3).join(' ')); await p.screenshot({ path: `${OUT}/${name}-rate.png` }) }
	await p.context().close()
	await after?.()
}
const names = Object.keys(SHOTS).filter((n) => !only || only.test(n))
calm()
const together = names.filter((n) => !SHOTS[n].alone)
for (let i = 0; i < together.length; i += 4) await Promise.all(together.slice(i, i + 4).map(take))
for (const n of names.filter((n) => SHOTS[n].alone)) await take(n)
await browser.close()
