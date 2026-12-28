// Priorité 2 des prises de détail : zones, calques, messages, fichiers, journal, clôture.
// Appelé par `capture-details.mjs`, qui fournit les repères d'écran.
import { ASSETS, DOMAIN, PASSWORD, VIEWS } from './scene.mjs'
import { WEB, login, q, sql } from './lib.mjs'
import { etat, opUrl, t } from './pw.mjs'

const CACHE = new URL('cache/', import.meta.url).pathname
const PASSED = "(select id from operations where name = 'Veille d’automne, Glandasse')"
const op = `operation_id = ${q(etat.op)}`
/** Partie de la page en points, pour une fenêtre de 1440 x 900. */
const PANEL = { x: 224, y: 112, width: 340 }, SETTINGS = { x: 462, y: 98, width: 816 }

// Le Journal s'arrête à la dernière ligne de la scène : ni connexions, ni gestes du tournage.
const journalNet = async (p) => {
	sql(`delete from log_entries where ${op} and id > (select id from log_entries where ${op} and content like '%: Bien reçu.' order by id desc limit 1);`)
	await p.reload(); await p.waitForTimeout(4000)
}

export const rares = ({ button, item, row, dialog, menu, openMenu }) => {
	const layer = (p, name) => p.getByRole('button', { name: t('workspace.layersPanel.row.menu', { name }) })
	const thread = (p, name) => p.getByText(name, { exact: true }).first().click()
	const poiMenu = async (p, name) => {
		const line = p.locator('.group\\/row').filter({ hasText: name })
		await line.hover()
		await line.getByRole('button', { name: t('workspace.equipes.rowMenu') }).click()
	}
	const wide = { 'faufil-messages-conversation-width': '520' }
	return {
		'fiche-zone': { tab: 'poi', act: async (p) => { await poiMenu(p, 'Feu interdit'); await item(p, 'common.edit').click(); await p.waitForTimeout(600); await p.keyboard.press('End'); await dialog(p).getByRole('combobox').first().selectOption({ label: t('workspace.zone.kindOptions.interdite') }) }, frame: (p) => [dialog(p)] },
		// Sans Périmètre enregistré, pour montrer « Proposer un cadre ».
		perimetre: { alone: true, tab: 'parametres/zone', before: () => sql(`update operations set perimeter_west = null, perimeter_south = null, perimeter_east = null, perimeter_north = null where id = ${q(etat.op)};`), after: () => sql(`update operations set perimeter_west = 5.33, perimeter_south = 44.68, perimeter_east = 5.5, perimeter_north = 44.79 where id = ${q(etat.op)};`), act: async (p) => {
			await button(p, 'workspace.parametres.perimeterPropose').click()
			await p.waitForTimeout(2500)
		}, clip: { x: 460, y: 112, width: 980, height: 680 } },
		'style-de-calque': { tab: 'calques', act: async (p) => { await layer(p, 'Circuits de veille').click(); await item(p, 'workspace.layersPanel.menu.settings').click() }, clip: { ...PANEL, width: 860, height: 700 } },
		'convertir-en-poi': { tab: 'calques', act: async (p) => { await layer(p, 'Die nord').click(); await item(p, 'workspace.layersPanel.menu.convertPoi').click(); await dialog(p).getByRole('combobox').selectOption({ label: 'Point d’eau' }) }, frame: (p) => [dialog(p)] },
		'catalogue-de-calques': { width: 1100, height: 760, tab: 'calques', act: async (p) => { await button(p, 'workspace.layersPanel.add').click(); await item(p, 'workspace.layersPanel.empty.catalog').click(); await p.waitForTimeout(1500); await dialog(p).getByRole('searchbox').or(dialog(p).getByRole('textbox')).first().fill('mobile'); await p.waitForTimeout(3000) }, frame: (p) => [dialog(p)] },
		'exporter-un-calque': { tab: 'calques', act: async (p) => { await layer(p, 'Circuits de veille').click(); await item(p, 'workspace.layersPanel.menu.exportGeoJson').click(); await p.waitForTimeout(600); await p.keyboard.press('End') }, frame: (p) => [dialog(p)] },
		'joindre-une-photo': { tab: 'messages', storage: wide, act: async (p) => { await thread(p, 'Drone de veille'); await p.getByTestId('composer-file-input').setInputFiles(`${CACHE}col-des-caux.jpg`); await p.getByPlaceholder(t('workspace.messages.composerPlaceholder', { target: 'Drone de veille', name: 'Drone de veille' })).or(p.locator('textarea')).first().fill('Peux-tu repasser au-dessus de ce secteur ?') }, clip: { x: 505, y: 600, width: 610, height: 300 } },
		'photo-en-grand': { width: 1100, height: 760, tab: 'messages', storage: wide, act: async (p) => { await thread(p, 'Drone de veille'); await p.waitForTimeout(1500); await p.getByRole('button', { name: /bois-de-laval/ }).or(p.locator('img[alt*="bois-de-laval"]')).first().click(); await p.waitForTimeout(1500) }, frame: (p) => [dialog(p)] },
		fichiers: { tab: 'files', act: (p) => p.waitForTimeout(1500), clip: { x: 224, y: 112, width: 830, height: 480 } },
		'lu-par': { tab: 'messages', storage: wide, act: async (p) => { await p.getByRole('button', { name: new RegExp(t('workspace.messages.readReceipt.aggregate_other').split(' ')[0]) }).first().click() }, clip: { x: 505, y: 112, width: 610, height: 420 } },
		'messages-non-lus': { tab: 'messages', storage: wide, act: (p) => button(p, 'workspace.messages.unreadFilter').click(), clip: { ...PANEL, width: 284, height: 460 } },
		'message-urgent': { tab: 'messages', storage: wide, act: (p) => thread(p, 'Guet Pas de Bret'), clip: { x: 505, y: 112, width: 610, height: 420 } },
		'tournee-menu': { tab: 'routing', act: async (p) => { await p.getByTestId('tour-card').first().getByRole('button', { name: new RegExp(t('workspace.routing.tourActions').split('{')[0]) }).click() }, clip: { ...PANEL, height: 420 } },
		'poi-suivant-automatique': { tab: 'parametres/autorisations', before: () => sql(`update operations set tour_auto_advance_enabled = false where id = ${q(etat.op)};`), act: async (p) => { await p.getByRole('switch').last().click(); await p.waitForTimeout(800) }, clip: { ...SETTINGS, width: 940, height: 540 }, alone: true },
		'ecrire-au-journal': { tab: 'journal', alone: true, act: async (p) => { await journalNet(p); await p.getByPlaceholder(t('workspace.journal.composerPlaceholder')).fill('Feu de branches éteint au bois de Laval.'); await p.getByRole('button', { name: t('workspace.journal.level.2'), exact: true }).click() }, clip: { ...PANEL, y: 560, height: 340 } },
		'filtrer-le-journal': { tab: 'journal', alone: true, act: async (p) => { await journalNet(p); await p.getByRole('button', { name: t('workspace.journal.filter.button') }).first().click() }, clip: { ...PANEL, width: 420, height: 590 } },
		'exporter-l-operation': { tab: 'parametres/general', act: (p) => button(p, 'workspace.parametres.export.open').click(), frame: (p) => [dialog(p)] },
		cloturer: { tab: 'parametres/general', act: (p) => p.getByRole('button', { name: t('workspace.parametres.steps.advance.ACTIVE') }).click(), frame: (p) => [p.getByRole('alertdialog').or(p.getByRole('dialog')).last()] },
		'operation-cloturee': { alone: true, before: () => sql(`update operations set status = 'CLOSED', activated_at = now() - interval '62 days', closed_at = now() - interval '61 days' where id = ${PASSED};`), url: () => opUrl('parametres/general', '').replace(etat.op, sql(`select id from operations where id = ${PASSED};`)), clip: { x: 462, y: 60, width: 978, height: 560 } },
		'point-temporaire': { alone: true, act: async (p) => {
			await row(p, 'bret').hover(); await row(p, 'bret').getByRole('checkbox').click()
			await p.mouse.click(905, 610, { button: 'right' })
			await p.getByText(t('workspace.poi.goHere'), { exact: true }).first().click()
			await p.waitForTimeout(2500)
			const id = sql(`update points_of_interest set dangerous = false, poi_type_id = (select id from poi_types where ${op} and name = 'Observation') where ${op} and temporary returning id;`)
			await p.reload(); await p.waitForTimeout(6000)
			await p.locator(`[data-poi-id="${id}"]`).click({ button: 'right' })
		}, clip: { x: 720, y: 380, width: 480, height: 400 }, after: () => sql(`delete from points_of_interest where ${op} and temporary;
			update assets set status_id = (select id from asset_status_definitions where ${op} and code = 'available') where id = ${q(etat.asset.bret)};`) },
		// Un véhicule et une zone de passage, le temps de la prise.
		'zone-evitee': { alone: true, view: 'lat=44.7265&lon=5.3990&zoom=12.7', before: async (chief) => {
			const ring = [[5.388, 44.724], [5.400, 44.727], [5.403, 44.719], [5.393, 44.716], [5.388, 44.724]]
			const like = JSON.parse(sql(`select json_build_object('assetTypeId', asset_type_id, 'organizationId', organization_id, 'teamId', team_id) from assets where id = ${q(etat.asset.die)};`))
			await chief.post('zone.create', { operationId: etat.op, name: 'Chantier forestier', zoneTypeId: sql(`select id from zone_types where ${op} and name = 'Feu interdit';`), type: 'interdite', geometry: { type: 'Polygon', coordinates: [ring] } })
			sql(`update zones set type = 'interdite' where ${op} and name = 'Chantier forestier';`)
			const asset = await chief.post('asset.create', { name: '4x4 Châtillon', operationId: etat.op, statusId: sql(`select id from asset_status_definitions where ${op} and code = 'available';`), ...like })
			await chief.post('position.setManualPosition', { operationId: etat.op, assetId: asset.id, lat: 44.7485, lon: 5.3790 })
			await chief.post('poiAssignment.assign', { assetId: asset.id, poiId: sql(`select id from points_of_interest where ${op} and name = 'Citerne de Laval';`) })
			await new Promise((r) => setTimeout(r, 6000))
		}, act: async (p) => { await p.mouse.move(1004, 470); await p.waitForTimeout(500) }, clip: { x: 700, y: 200, width: 640, height: 620 }, after: () => sql(`delete from zones where ${op} and name = 'Chantier forestier'; delete from asset_position_history where asset_id in (select id from assets where ${op} and name = '4x4 Châtillon'); delete from assets where ${op} and name = '4x4 Châtillon';`) },
		// Un lien public n'existe que pour un exercice : l'opération en devient un le temps des deux prises.
		'lien-public': { alone: true, tab: 'parametres/participants', before: async (chief) => {
			sql(`update operations set type = 'TRAINING' where id = ${q(etat.op)};`)
			if (!sql(`select 1 from operation_public_links where ${op};`)) await chief.post('operationPublicLink.create', { operationId: etat.op, label: 'Mairie du village' })
			sql(`update operation_public_links set view_count = 6, last_viewed_at = now() - interval '40 minutes' where ${op};`)
		}, act: (p) => p.getByRole('tab').nth(1).click(), clip: { ...SETTINGS, width: 978, y: 425, height: 165 }, after: () => sql(`update operations set type = 'REAL' where id = ${q(etat.op)};`) },
		'vue-du-lien-public': { alone: true, before: () => sql(`update operations set type = 'TRAINING' where id = ${q(etat.op)};`), url: async (p) => {
			await p.context().clearCookies()
			return `${WEB}/p/${etat.op}#${sql(`select secret from operation_public_links where ${op} limit 1;`)}`
		}, act: (p) => p.waitForTimeout(6000), clip: { x: 0, y: 0, width: 1440, height: 900 }, after: () => sql(`update operations set type = 'REAL' where id = ${q(etat.op)};`) },
		'bulle-sur-la-carte': { alone: true, act: async (p) => {
			await (await login(`${ASSETS.bret.crew[0]}@${DOMAIN}`, PASSWORD)).post('message.send', { operationId: etat.op, targetType: 'asset', targetId: etat.asset.bret, targetAssetId: etat.asset.bret, text: 'La fumée a disparu côté Laval.', lat: etat.final.bret.lat, lon: etat.final.bret.lon, capturedAt: new Date().toISOString() })
			await p.getByTestId('message-map-bubble').waitFor()
		}, frame: (p) => [p.getByTestId('message-map-bubble')], pad: 90, after: () => sql(`delete from messages where ${op} and text = 'La fumée a disparu côté Laval.';`) },
	}
}
