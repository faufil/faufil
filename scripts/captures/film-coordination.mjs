// Filme chaque fonction de l'App Coordination. Usage : SCENE=massif node film-coordination.mjs <dossier> [filtre]
// Écrit pour la scène « massif ». Les prises se suivent dans l'ordre et changent la scène : refaire un semis avant.
import { readFileSync, writeFileSync } from 'node:fs'
import { along, login, meters, q, sql } from './lib.mjs'
import { Film, FPS } from './film.mjs'
import { browser, etat, opUrl, session, t } from './pw.mjs'
import { ASSETS, DOMAIN, ETAT, PASSWORD, SOLO, STYLE, VIEWS } from './scene.mjs'

const OUT = process.argv[2] ?? 'sortie/video', only = process.argv[3]
const { op, asset, final } = etat
const who = (n) => login(`${n}@${DOMAIN}`, PASSWORD)
const LARGE = VIEWS.large
const [LAT, LON] = [44.7375, 5.4105]
const report = (s, k, p) => s.post('position.report', { operationId: op, lat: p.lat, lon: p.lon, accuracy: 6, heading: p.heading ?? 0, speed: p.speed ?? 1.3, batteryLevel: ASSETS[k].battery, capturedAt: new Date().toISOString() })

/** Pixel d'un lieu, pour une vue donnée de la carte. */
async function pixel(p, view, lon, lat) {
	const v = Object.fromEntries(new URLSearchParams(view)), b = await p.locator('.maplibregl-canvas').first().boundingBox()
	const w = 512 * 2 ** v.zoom, X = (l) => ((l + 180) / 360) * w, Y = (l) => ((1 - Math.asinh(Math.tan((l * Math.PI) / 180)) / Math.PI) / 2) * w
	return [b.x + b.width / 2 + X(lon) - X(+v.lon), b.y + b.height / 2 + Y(lat) - Y(+v.lat)]
}
const btn = (p, name, exact = false) => p.getByRole('button', { name, exact }).first()
const text = (p, t) => p.getByText(t, { exact: true }).first()
// Une ligne du panneau Coordination (le même nom est aussi écrit sur la carte).
const row = (p, k) => p.locator(`[data-testid=asset-row][data-asset-id="${asset[k]}"]`)
const item = (p, name) => p.getByRole('menuitem', { name }).first()
/** Fait avancer des Moyens sur leur itinéraire en cours, en accéléré, au fil des images. */
async function drive(f, list) {
	const chief = await who('claire'), active = await chief.get('poiAssignment.listActive', { operationId: op }), routes = await chief.get('poiAssignment.listRoutes', { operationId: op })
	const runs = await Promise.all(list.map(async ([k, from, to, seconds]) => {
		const a = active.find((x) => x.assetId === asset[k]), line = routes.find((x) => x.poiAssignmentId === a.id).geometry.coordinates
		return { k, from, to, seconds, line, s: await who(ASSETS[k].crew[0]) }
	}))
	// animate.mjs lâche ces Moyens, puis les reprend là où la vidéo les laisse.
	const e = JSON.parse(readFileSync(ETAT))
	for (const x of runs) e.final[x.k] = { ...e.final[x.k], ...along(x.line, x.to) }
	writeFileSync(ETAT, JSON.stringify({ ...e, tenus: list.map(([k]) => k) }, null, 1))
	const t0 = f.n / FPS
	f.each.push(async (temps) => {
		if (f.n % Math.ceil(FPS / 10)) return
		await Promise.all(runs.map((r) => { const x = Math.min(1, (temps - t0) / r.seconds); return x < 1 && report(r.s, r.k, along(r.line, r.from + (r.to - r.from) * x)) }))
	})
	return Object.fromEntries(active.map((a) => [Object.keys(asset).find((k) => asset[k] === a.assetId), a]))
}

const DESSIN = 'lat=44.7215&lon=5.4300&zoom=13.1', CALAGE = 'lat=44.7215&lon=5.4300&zoom=12.7'
// Les calques créés par une vidéo, après ceux de la scène.
const retirerCalques = () => { for (const table of ['layers', 'map_layers']) sql(`delete from ${table} where operation_id = ${q(op)} and id > (select id from layers where operation_id = ${q(op)} and name like 'Réserves%');`) }
const CLIPS = {
	'01-suivi-en-direct': { view: LARGE, act: async (p, f) => {
		await f.hold(1)
		const a = await drive(f, [['laval', 0.02, 1, 11], ['chatillon', 0.05, 0.96, 12], ['die', 0.05, 0.9, 13]])
		await f.hold(1.5)
		await f.to(row(p, 'laval')); await f.click(row(p, 'laval').getByLabel(t('workspace.equipes.locate')), 0.9); await f.wait(4500); await f.hold(8.8)
		await (await who('marion')).post('poiAssignment.markArrived', { id: a.laval.id })
		await f.wait(500); await f.hold(3.5)
	} },
	'02-envoyer-un-moyen': { view: LARGE, act: async (p, f) => {
		await f.hold(0.8); await f.click(row(p, 'vtt'), 0.8)
		await f.click(btn(p, t('workspace.equipes.sendToPoi')), 0.8)
		await f.click(p.getByPlaceholder(t('workspace.equipes.poiPickerSearch')), 0.2); await f.type('Chute'); await f.hold(0.6)
		await f.click(p.getByRole('dialog').getByText('Chute de pierres'), 0.3)
		await f.wait(1500); await f.hold(2.5)
		const a = (await (await who('claire')).get('poiAssignment.listActive', { operationId: op })).find((x) => x.assetId === asset.vtt)
		await (await who('louis')).post('poiAssignment.acknowledge', { id: a.id })
		await f.wait(400); await f.hold(3)
	} },
	'03-routage': { tab: 'routing', view: LARGE, act: async (p, f) => {
		await f.hold(1.2); await f.click(btn(p, t('workspace.routing.newRouting')), 1)
		await f.click(btn(p, t('workspace.routing.distribution.allAvailable')), 0.7); await f.click(btn(p, t('workspace.routing.distribution.all'), true), 1)
		await f.click(btn(p, t('workspace.routing.distribution.propose')), 0.3); await f.wait(3000); await f.hold(3.5)
		await f.click(btn(p, t('workspace.routing.distribution.apply')), 0.3); await f.wait(2500); await f.hold(4)
	} },
	'04-messages': { tab: 'messages', view: VIEWS.messages, storage: { 'faufil-messages-conversation-width': '520', 'faufil-rail-expanded': 'false' }, act: async (p, f) => {
		await f.hold(0.8); await f.click(text(p, 'Binôme Laval'), 1.2)
		await f.click(p.getByPlaceholder(/^Message à/), 0.3); await f.type('Où en êtes-vous ? Le 4x4 arrive avec la réserve d’eau.'); await f.hold(0.4)
		await f.click(btn(p, t('workspace.messages.send'), true), 0.2); await f.wait(600); await f.hold(2)
		const s = await who('marion')
		await s.post('message.markRead', { messageId: sql(`select id from messages where operation_id = ${q(op)} and author_id = ${q(etat.users.claire)} order by created_at desc limit 1;`) })
		await f.wait(300); await f.hold(0.8)
		await s.post('message.send', { operationId: op, targetType: 'asset', targetId: asset.laval, targetAssetId: asset.laval, text: 'On y est : un feu de branches mal éteint. On l’arrose, rien autour.', lat: final.laval.lat, lon: final.laval.lon, capturedAt: new Date().toISOString() })
		await f.wait(600); await f.hold(4)
	} },
	'05-sos': { view: LARGE, act: async (p, f) => {
		await f.hold(1.5); await f.to([900, 430]); const s = await who('nina')
		await s.post('alert.raiseSos', { operationId: op }); await f.wait(700); await f.hold(3)
		await f.click(btn(p, t('workspace.alerts.acknowledge')), 0.2); await f.wait(500); await f.hold(1.8)
		await f.select(p.getByLabel(t('workspace.alerts.dispatch')).first(), asset.romeyer, 0.3); await f.wait(1800); await f.hold(4)
		await f.click(btn(p, t('workspace.alerts.lift'), true), 0.9); await f.click(p.getByRole('alertdialog').getByRole('button', { name: t('workspace.alerts.lift') }), 0.2); await f.wait(500); await f.hold(2.5)
	} },
	'06-check-in-manque': { view: LARGE, act: async (p, f) => {
		await f.hold(1.2); await f.to(row(p, 'caux')); await f.hold(1.2)
		const outing = `operation_id = ${q(op)} and asset_id = ${q(asset.caux)}`
		sql(`update solo_outings set next_check_in_due_at = now() - make_interval(mins => grace_minutes + 1) where ${outing};`)
		for (let i = 0; i < 90 && !sql(`select 1 from alerts where ${outing} and cause = 'check_in_missed' and closed_at is null;`); i++) await p.waitForTimeout(700)
		await f.wait(600); await f.hold(3); await f.click(btn(p, t('workspace.alerts.acknowledge')), 0.2); await f.wait(500); await f.hold(3)
		await (await who('mila')).post('soloOuting.checkIn', { id: sql(`select id from solo_outings where ${outing} and ended_at is null;`), clientId: 'tournage' }); await f.wait(700); await f.hold(3.5)
	} },
	'07-sortie-en-solo': { view: LARGE, act: async (p, f) => {
		await f.hold(1); await f.to(row(p, 'vtt')); await f.click(btn(p, t('workspace.equipes.assetRowMenu', { name: 'VTT de liaison' })), 0.7)
		await f.click(item(p, t('workspace.soloOuting.startMenu')), 1.2); await f.click(p.getByRole('dialog').getByRole('button', { name: t('workspace.soloOuting.start') }), 0.2)
		await f.wait(700); await f.hold(1); await f.to(row(p, 'vtt')); await f.hold(3)
	} },
	'08-nouveau-point': { tab: 'poi', view: LARGE, act: async (p, f) => {
		await f.hold(1); const [x, y] = await pixel(p, LARGE, 5.392, 44.728)
		await f.move(x, y); await f.hold(0.2); await p.mouse.click(x, y, { button: 'right' }); await f.hold(0.9)
		await f.click(p.getByText(t('workspace.map.createPoiHere')).first(), 0.8)
		if (await p.getByRole('menuitem', { name: 'Observation' }).count()) await f.click(item(p, 'Observation'), 0.3)
		await f.wait(900); await f.hold(0.6)
		await p.getByRole('dialog').getByLabel(t('workspace.poi.name')).fill(''); await f.type('Ancien camp, à nettoyer'); await f.hold(0.4)
		await f.select(p.getByRole('dialog').getByLabel(t('workspace.poi.type')), { label: 'Observation' }, 0.5)
		const box = p.getByRole('dialog').getByRole('checkbox'); if (await box.isChecked()) await f.click(box, 0.4)
		await f.click(p.getByRole('dialog').getByRole('button', { name: t('common.save') }), 0.2); await f.wait(700); await f.hold(3)
	} },
	'09-dessiner-une-zone': { tab: 'poi', view: LARGE, act: async (p, f) => {
		await f.hold(0.8); await f.click(btn(p, t('workspace.poi.zone'), true), 0.8); await f.click(item(p, 'Feu interdit'), 0.6)
		const ring = [[5.397, 44.738], [5.413, 44.7355], [5.418, 44.7235], [5.404, 44.7165], [5.391, 44.7255]]
		for (const c of ring) await f.click(await pixel(p, LARGE, ...c), 0.1)
		await f.click(await pixel(p, LARGE, ...ring[0]), 1)
		await f.click(p.getByRole('dialog').getByLabel(t('workspace.zone.name')), 0.2); await f.type('Bois de Sallières'); await f.hold(0.4)
		await f.click(p.getByRole('dialog').getByRole('button', { name: t('common.save') }), 0.2); await f.wait(700); await f.hold(3)
	} },
	'10-calques': { tab: 'calques', view: LARGE, act: async (p, f) => {
		await f.hold(1.2); await f.click(p.getByLabel(t('workspace.layersPanel.row.showHere', { name: 'Tour en 4x4' })), 1.6)
		await f.click(p.getByLabel(t('workspace.layersPanel.row.hideHere', { name: 'Croix de Justin' })), 1.2)
		await f.click(p.getByLabel(t('workspace.layersPanel.row.showHere', { name: 'Croix de Justin' })), 1); await f.click(p.getByLabel(t('workspace.layersPanel.row.menu', { name: 'Circuits de veille' })), 0.7)
		await f.click(item(p, t('workspace.layersPanel.menu.settings')), 3)
	} },
	'11-journal': { view: LARGE, act: async (p, f) => {
		await f.hold(0.6); await f.click(btn(p, t('workspace.tabs.journal')), 1.5)
		await f.click(p.getByPlaceholder(t('workspace.journal.composerPlaceholder')), 0.2); await f.type('Feu de branches éteint au bois de Laval. Le binôme reste sur place 30 minutes.'); await f.hold(0.3)
		await f.click(btn(p, t('workspace.messages.send'), true), 0.2); await f.wait(600); await f.hold(2)
		await f.click(p.getByPlaceholder(t('workspace.journal.search.placeholder')), 0.2); await f.type('fumée'); await f.wait(800); await f.hold(2)
		for (let i = 0; i < 5; i++) { await p.keyboard.press('Backspace'); await f.hold(0.07) } await f.wait(600); await f.hold(0.5)
		await f.click(btn(p, t('workspace.journal.export.button')), 2)
	} },
	'12-remontee-dans-le-temps': { tab: 'timeTravel', view: LARGE, act: async (p, f) => {
		await f.hold(1); const frise = await p.getByRole('slider').boundingBox(), y = frise.y + frise.height / 2
		await f.drag([frise.x + frise.width - 3, y], [frise.x + frise.width * 0.12, y], 1.8); await f.wait(2500); await f.hold(0.6)
		await f.click(btn(p, '×16'), 0.4); await f.click(btn(p, 'Lecture'), 4.5)
		// Le curseur du temps ne recharge la carte qu'au relâchement : on saute donc d'un moment à l'autre.
		for (const at of [0.42, 0.9]) { await f.click([frise.x + frise.width * at, y], 0.1); await f.wait(2000); await f.hold(0.5); if (await btn(p, 'Lecture').count()) await f.click(btn(p, 'Lecture'), 4) }
		await f.click(btn(p, t('workspace.timeTravel.backToLive')), 0.2); await f.wait(1500); await f.hold(2)
	} },
	'13-fonds-de-carte': { view: LARGE, act: async (p, f) => {
		await f.hold(1); await f.click(btn(p, t('workspace.map.settings')), 0.8)
		for (const n of ['Streets', 'Positron', 'IgnOrtho', 'IgnPlan'].map((n) => t(`workspace.map.basemap${n}`))) { await f.click(btn(p, n), 0.1); for (let i = 0; i < 6; i++) { await p.clock.runFor(200); await p.waitForTimeout(700) } await f.hold(2) }
	} },
	'14-rechercher-un-lieu': { view: LARGE, act: async (p, f) => {
		await f.hold(0.8); await f.click(btn(p, t('workspace.mapSearch.open')), 0.3); await f.type('Romeyer', 0.12); await f.wait(1500); await f.hold(1.6)
		await f.click(p.getByText('Romeyer, France', { exact: true }).first(), 0.2); await f.hold(1); await f.wait(1500); await f.hold(3)
	} },
	'15-filtrer-et-vue-compacte': { view: LARGE, act: async (p, f) => {
		await f.hold(0.8); await f.click(p.getByText('En route', { exact: true }).first(), 1.8); await f.click(p.getByText('En route', { exact: true }).first(), 0.8)
		await f.click(p.getByPlaceholder(t('workspace.equipes.filterPlaceholder')), 0.2); await f.type('4x4'); await f.hold(1.6)
		for (let i = 0; i < 3; i++) { await p.keyboard.press('Backspace'); await f.hold(0.1) } await f.hold(0.5)
		await f.click(btn(p, t('workspace.compact.showCompact')), 3)
	} },
	'16-parametres': { tab: 'parametres', view: LARGE, act: async (p, f) => {
		await f.hold(1.2); for (const n of ['autorisations', 'securite', 'participants', 'moyens'].map((k) => t(`workspace.parametres.tabs.${k}`))) { await f.click(p.getByRole('link', { name: n }).or(btn(p, n)).first(), 0.2); await f.wait(700); await f.hold(2.2) }
	} },
	'17-inviter': { tab: 'parametres', view: LARGE, act: async (p, f) => {
		await f.hold(1); await f.click(btn(p, t('workspace.parametres.overview.invite')), 0.3); await f.wait(900); await f.hold(1.2)
		await f.click(p.locator('main, body').getByRole('button', { name: t('workspace.parametres.overview.invite') }).last(), 0.3); await f.wait(900); await f.hold(1.5)
		await f.click(btn(p, t('operationMembers.inviteDialog.createQr')), 0.2); await f.wait(1200); await f.hold(3.5)
	} },
	// Lucie Ferrand vient de `preparer-details.mjs`.
	'18-affecter-une-personne': { view: LARGE, scale: 2, before: async (boss) => {
		await boss.post('operationMember.addExisting', { operationId: op, userId: sql(`select id from users where email = ${q(`lucie@${DOMAIN}`)};`), role: 'MEMBER' })
	}, act: async (p, f) => {
		await f.hold(0.8); await f.click(btn(p, t('common.edit'), true), 1)
		await f.click(btn(p, t('workspace.equipes.assignPersonTo', { name: 'VTT de liaison' })), 0.9)
		await f.type('Lucie'); await f.hold(0.6)
		await f.click(p.getByRole('option', { name: /Lucie Ferrand/ }), 0.2); await f.wait(900); await f.hold(1.2)
		await f.click(btn(p, t('workspace.equipes.endEditMode'), true), 0.6)
		await f.click(row(p, 'vtt'), 2.5)
	}, after: () => sql(`delete from assignments where asset_id = ${q(asset.vtt)} and user_id = (select id from users where email = ${q(`lucie@${DOMAIN}`)});
		delete from operation_members where operation_id = ${q(op)} and user_id = (select id from users where email = ${q(`lucie@${DOMAIN}`)});`) },
	'19-dessiner-un-objet': { tab: 'calques', width: 1200, view: DESSIN, scale: 2, style: 'positron', act: async (p, f) => {
		await f.hold(0.8); await f.click(btn(p, t('workspace.layersPanel.add'), true), 0.8)
		await f.click(item(p, t('workspace.layersPanel.menu.addDrawLine')), 0.8)
		const line = [[5.4205, 44.7300], [5.4275, 44.7322], [5.4340, 44.7300], [5.4430, 44.7322]]
		for (const c of line) { await f.click(await pixel(p, DESSIN, ...c), 0.05) }
		await f.wait(400); await p.keyboard.press('Enter'); await f.wait(1200); await f.hold(1)
		const nom = p.getByTestId('layer-feature-sheet').getByLabel(t('workspace.layerFeature.name'), { exact: true })
		await f.click(nom, 0.2); await nom.fill(''); await f.type('Sentier à baliser'); await p.keyboard.press('Tab'); await f.wait(900); await f.hold(1.8)
	}, after: retirerCalques },
	'20-importer-un-fichier': { tab: 'calques', width: 1200, view: DESSIN, scale: 2, style: 'positron', act: async (p, f) => {
		await f.hold(0.8); await f.click(btn(p, t('workspace.layersPanel.import'), true), 1)
		const w = p.getByTestId('layer-import-wizard')
		await f.to([600, 330]); await p.getByTestId('layer-import-file').setInputFiles({ name: 'bornes-incendie.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: [['Laval nord', 5.4262, 44.7205], ['Laval sud', 5.4215, 44.7142], ['Aix', 5.4085, 44.7100], ['Sallières', 5.4040, 44.7290], ['Piste des Caux', 5.4480, 44.7200]].map(([nom, x, y], i) => ({ type: 'Feature', properties: { nom, debit: 60 + 15 * i }, geometry: { type: 'Point', coordinates: [x, y] } })) })) })
		await f.wait(1500); await f.hold(1.5)
		for (let i = 0; i < 2; i++) if (await w.getByRole('button', { name: t('common.continue') }).count()) { await f.click(w.getByRole('button', { name: t('common.continue') }), 0.3); await f.wait(700); await f.hold(1.6) }
		await f.click(w.getByRole('button', { name: new RegExp(`^${t('workspace.layersPanel.import')} |^Import `) }).last(), 0.3); await f.wait(2000); await f.hold(3)
	}, after: retirerCalques },
	'21-caler-une-image': { tab: 'calques', width: 1200, view: CALAGE, scale: 2, style: 'positron', act: async (p, f) => {
		await f.hold(0.8); await f.click(btn(p, t('workspace.layersPanel.import'), true), 1)
		await f.to([600, 330]); await p.getByTestId('layer-import-file').setInputFiles(new URL('cache/carte-ancienne.jpg', import.meta.url).pathname)
		await f.wait(2500); await f.hold(1.5)
		const coins = await Promise.all((await p.getByLabel(t('workspace.layersPanel.imagePlacement.corner')).all()).map((c) => c.boundingBox()))
		const c = coins.map((b) => [b.x + b.width / 2, b.y + b.height / 2]), centre = [0, 1].map((k) => c.reduce((s, v) => s + v[k], 0) / c.length)
		const vrai = await pixel(p, CALAGE, 5.43, 44.72); console.log(centre, vrai, c)
		await f.drag([centre[0] + 40, centre[1] + 40], [vrai[0] + 40, vrai[1] + 40], 1.2); await f.wait(300); await f.hold(0.6)
		const coin = c.sort((a, b) => b[0] + b[1] - a[0] - a[1])[0]
		await f.drag([coin[0] + vrai[0] - centre[0], coin[1] + vrai[1] - centre[1]], await pixel(p, CALAGE, 5.46, 44.705), 1.4); await f.wait(300); await f.hold(1)
		await f.click(btn(p, t('workspace.layersPanel.imagePlacement.validate')), 0.3); await f.wait(2500); await f.hold(2.5)
	}, after: retirerCalques },
}

const names = Object.keys(CLIPS).filter((n) => !only || new RegExp(only).test(n))
for (const name of names) {
	const { tab = 'equipes', view, act, before, after, ...o } = CLIPS[name]
	await before?.(await who('claire'))
	const p = await session({ width: 1440, height: 810, scale: 4 / 3, style: STYLE, clock: true, ...o })
	const f = new Film(p, `${OUT}/${name}.mp4`)
	// Restes d'une prise précédente et connexions du tournage : rien à faire à l'image.
	const mine = `operation_id = ${q(op)}`
	sql(`delete from alerts where ${mine} and closed_at is null;
	${Object.entries(SOLO).map(([k, o]) => `update solo_outings set next_check_in_due_at = now() + interval '${o.next + 6} minutes', last_check_in_at = now() - interval '${o.every - o.next - 6} minutes' where ${mine} and asset_id = ${q(asset[k])} and ended_at is null;`).join('\n')}`)
	const boss = await who('claire')
	for (const a of await boss.get('poiAssignment.listActive', { operationId: op })) if (a.targetAssetId) await boss.post('poiAssignment.unassign', { id: a.id })
	try {
		await p.goto(opUrl(tab, view)); await p.waitForTimeout(3000); sql(`delete from log_entries where ${mine} and content like 'Connexion de %';`); await f.start(); await act(p, f)
		console.log('ok', name, (await f.end()).toFixed(1), 's')
	} catch (e) {
		console.log('RATÉ', name, e.message.split('\n').slice(0, 3).join(' '))
		if (f.ff) { await p.screenshot({ path: `${OUT}/${name}-rate.png`, scale: 'css' }); await f.end() }
	}
	await after?.()
}
if (names[0]?.startsWith('01')) writeFileSync(ETAT, JSON.stringify({ ...JSON.parse(readFileSync(ETAT)), tenus: [] }, null, 1))
await browser.close()
