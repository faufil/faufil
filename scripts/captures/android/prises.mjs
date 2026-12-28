// Une vue par numéro : node prises.mjs 01 03 … (SORTIE = dossier, LANGUE=en pour l'anglais)
import { randomUUID } from 'node:crypto'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import * as o from './outils.mjs'
const { as, camera, etat, exists, find, q, sh, shot, sleep, sql, tap, type } = o
const EN = process.env.LANGUE === 'en', T = (fr, en) => (EN ? en : fr)
const e = etat(), op = e.op, moyen = e.asset.valcroissant, sortie = `operation_id = ${q(op)} and asset_id = ${q(moyen)} and ended_at is null`
const carte = async () => { await tap(T('Carte', 'Map'), 0.8) }
const large = () => camera(5.4304, 44.744, 12), pres = () => camera(5.4305, 44.7418, 13.8)
/** La Sortie en solo de Nina, prochain Check-in dans « min » minutes ; l'app la relit toutes les 15 s. */
const solo = (min, en = 'null') => sql(`update solo_outings set no_network_until = ${en}, next_check_in_due_at = now() + interval '${min} minutes' where ${sortie};`)
/** Un émulateur n'a pas de mouvement : sans cela le suivi se croit immobile et ne bouge pas. */
const bouger = () => o.js("(()=>{const m=[...__r.getModules()].find(([,x])=>/react-native-background-geolocation\\/src\\/index\\.[jt]s$/.test(x.verboseName||''));if(!m)return 'introuvable';const d=__r(m[0]);(d.default||d).changePace(true);return 'en mouvement'})()")
const P = {}
P['01'] = async () => { await carte(); await large(); await sleep(3.5); shot('01-carte-massif') }
P['02'] = async () => {
	const nina = await as('nina'), bastien = await as('bastien'), photo = 'La fumée vue d’ici.'
	if (!sql(`select 1 from messages where operation_id = ${q(op)} and text = ${q(photo)};`)) {
		const { API } = await import(join(o.REPO, 'scripts/captures/lib.mjs')), id = randomUUID()
		const r = await fetch(`${API}/api/auth/sign-in/email`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://localhost:5173' }, body: JSON.stringify({ email: 'nina@example.org', password: o.PASS }) })
		const f = new FormData(); for (const [k, v] of Object.entries({ id, operationId: op, targetType: 'asset', targetAssetId: moyen })) f.set(k, v)
		f.set('file', new File([readFileSync(process.env.PHOTO)], 'fumee.jpg', { type: 'image/jpeg' }))
		const u = await fetch(`${API}/api/message-attachments`, { method: 'POST', body: f, headers: { origin: 'http://localhost:5173', cookie: r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') } })
		if (!u.ok) throw new Error(`photo : ${u.status} ${await u.text()}`)
		const dest = { operationId: op, targetType: 'asset', targetAssetId: moyen, urgent: false }
		await nina.post('message.send', { ...dest, text: photo, attachmentIds: [id] })
		await bastien.post('message.send', { ...dest, text: 'Merci Nina, très utile !' })
		sql(`update messages set created_at = now() - interval '6 minutes' where text = ${q(photo)}; update messages set created_at = now() - interval '3 minutes' where text like 'Merci Nina, très utile%';`)
		await o.relancer()
	}
	await tap('Messages', 3); shot('02-messages-photo')
}
P['03'] = async () => { await carte(); await camera(5.4335, 44.7395, 14.2); await sleep(2.5); await tap('#map-add-poi'); await find('#add-poi-all-types'); await sleep(1.5); shot('03-ajouter-un-point'); await tap('#add-poi-close', 1) }
P['04'] = async () => { solo(18); await sleep(16); await carte(); await pres(); await sleep(3.5); shot('04-sortie-en-solo') }
P['05'] = async () => { solo(-0.2); await carte(); await pres(); await find(T('Tout va bien ?', 'All good?'), 25); await sleep(1.5); shot('05-check-in'); await tap('#solo-check-in', 1); solo(18) }
P['06'] = async () => {
	await carte(); await pres(); await sleep(2)
	const b = await find('#sos-button'), x = (b.x1 + b.x2) / 2, y = (b.y1 + b.y2) / 2
	sh(`input swipe ${x} ${y} ${x} ${y} 3400`); await find('#sos-overlay-triggered', 6).catch(() => {}); shot('06-sos'); await sleep(4); shot('06b-sos-bandeau')
}
P['06-fin'] = async () => { await tap('#sos-lift', 1); await tap('#sos-lift-confirm', 2) }
P['07'] = async () => {
	await carte(); writeFileSync(process.env.GPS_FILE, JSON.stringify({ route: [[5.4447, 44.7565], [5.4447, 44.7568], [5.4447, 44.757]] })); console.log(await bouger())
	for (let i = 0; i < 40 && !(+sql(`select lat from positions where asset_id = ${q(moyen)} order by captured_at desc limit 1`) > 44.75); i++) await sleep(0.5)
	await sleep(1); await camera(5.4465, 44.757, 13.6); await tap('#solo-options', 1.2); await tap('#solo-no-network', 1.2); await tap('#solo-absence-120', 0.8); shot('07b-annoncer-hors-reseau'); await tap('#solo-absence-confirm', 2.5)
	await camera(5.4465, 44.757, 13.6); await sleep(3); shot('07-hors-reseau'); solo(18); rmSync(process.env.GPS_FILE); await sleep(4)
}
P['08'] = async () => { await carte(); await pres(); await tap('#map-search-fab', 1); type('citerne'); await sleep(3); shot('08-recherche'); await tap('#map-search-collapse', 1) }
P['09'] = async () => { await carte(); await pres(); await tap('#map-settings-trigger', 1.5); await tap('#map-display-basemap-streets', 3); shot('09-affichage-de-la-carte'); await tap('#map-display-basemap-ign-plan', 1); await tap('#map-display-close', 1) }
P['12'] = async () => { await tap(T('Moi', 'Me'), 2.5); shot('12-moi-equipe') }
/** Retire la Tournée de Nina. */
const sansTournee = async (b) => { for (const x of await b.get('tour.list', { operationId: op })) for (const y of x.stops ?? [x]) if ((y.assetId ?? x.assetId) === moyen) await b.post('tour.removeStop', { id: y.stopId ?? y.id }).catch((z) => console.log(z.message)) }
P['14-fin'] = async () => sansTournee(await as('bastien'))
/** Destination donnée par le PC, puis navigation. */
P['11'] = async () => {
	const b = await as('bastien')
	await b.post('poiAssignment.assign', { assetId: moyen, poiId: e.poi.eauSallieres })
	await carte(); console.log(await bouger()); await find('#destination-card', 25)
	if (await exists('#route-suggestion-notice')) { const n = await find('#route-suggestion-notice'); await tap([n.x2 - 85, (n.y1 + n.y2) / 2 - 40], 1) }
	await camera(5.4185, 44.7415, 12.9); await sleep(5); shot('11-destination'); await tap('#destination-card-navigate', 8); shot('11b-navigation')
}
P['11-fin'] = async () => { const n = await as('nina'), d = await n.get('poiAssignment.myCurrent', { operationId: op }); if (d) await (await as('bastien')).post('poiAssignment.unassign', { id: d.id }) }
P['14'] = async () => { const b = await as('bastien'); await sansTournee(b); await sleep(4); for (const k of ['valcroissant', 'arbre', 'departJustin']) await b.post('tour.addStop', { assetId: moyen, poiId: e.poi[k] }); await sleep(6); await carte(); if (await exists('#tour-change-notice')) { const n = await find('#tour-change-notice'); await tap([n.x2 - 80, (n.y1 + n.y2) / 2], 1) } await pres(); await sleep(3); shot('14-tournee') }
/** Réglages d'une nouvelle Sortie : termine celle en cours, puis la relance. */
P['10'] = async () => {
	await carte(); await pres(); await tap('#solo-options', 1.2); await tap('#solo-end', 2.5)
	await tap('#solo-start', 1.5); await tap('#solo-duration-240', 0.6); await tap('#solo-interval-30', 0.6); await tap('#solo-grace-10', 0.8); shot('10-reglages-sortie-solo'); await tap('#solo-start-confirm', 3)
}
// « Prolonger » : la feuille, 1 h choisie, sans valider.
P['15'] = async () => { solo(18); await sleep(16); await carte(); await pres(); await tap('#solo-options', 1.2); await tap('#solo-extend', 1.5); await tap('#solo-extend-duration-60', 0.8); shot('15-prolonger-la-sortie'); await tap(T('Annuler', 'Cancel'), 1) }
for (const n of process.argv.slice(2)) { try { await P[n]() } catch (err) { console.log(n, 'RATÉ', err.message); process.exitCode = 1 } }
process.exit()
