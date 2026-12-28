// Les mêmes vues sur le simulateur iPhone, par le pilote de ../iphone : node prises-iphone.mjs connexion 01 02 …
process.env.APPAREIL ??= 'iphone' // ou « ipad »
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
const o = await import('./outils.mjs'), i = await import('../iphone/lib-video.mjs')
const { etat, mod, q, sleep, sql, as, PASS } = o, { cmd, exists, find, gps, press, simctl, type, UDID } = i
/** La liaison avec Metro se coupe parfois un instant : on réessaie. */
const tenace = (f) => async (...a) => { for (let n = 0; ; n++) try { return await f(...a) } catch (err) { if (n > 5) throw err; await sleep(1) } }
const js = tenace(o.js), camera = tenace(o.camera)
const IPAD = process.env.APPAREIL === 'ipad' // écran plus large : cadrages à part
const APP = 'com.navisfield.debug', SORTIE = process.env.SORTIE ?? join(o.REPO, `sortie-captures/${process.env.APPAREIL}/fr`), TZ = process.env.FUSEAU ?? 'Asia/Bangkok'
const e = etat(), op = e.op, moyen = e.asset.valcroissant, sortie = `operation_id = ${q(op)} and asset_id = ${q(moyen)} and ended_at is null`
const tap = async (s, after = 0.5) => { const f = await i.tap(s, { gap: 0, timeout: 12 }); await sleep(after); return f }
const maison = () => gps(e.final.valcroissant.lat, e.final.valcroissant.lon)
async function shot(nom) {
	simctl('status_bar', UDID, 'override', '--time', new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: TZ }), '--batteryState', 'discharging', '--batteryLevel', '100', '--wifiBars', '3', ...(IPAD ? ['--cellularMode', 'notSupported'] : ['--cellularBars', '4', '--operatorName', '']), '--dataNetwork', 'wifi')
	await sleep(0.4); mkdirSync(SORTIE, { recursive: true }); simctl('io', UDID, 'screenshot', '--type=png', join(SORTIE, `${nom}.png`)); console.log('image', nom)
}
async function relancer() {
	try { simctl('terminate', UDID, APP) } catch {}
	execFileSync('xcrun', ['simctl', 'launch', UDID, APP], { env: { ...process.env, SIMCTL_CHILD_TZ: TZ }, stdio: 'ignore' })
	for (let n = 0; n < 40; n++) { await sleep(0.7); try { if (await o.js(`(()=>{const d=${mod('LogBox/Data/LogBoxData.js')};d.setDisabled(true);d.clear();return d.isDisabled()})()`)) return await sleep(3) } catch {} }
	throw new Error("l'app ne démarre pas")
}
const carte = () => tap('Carte', 0.8), large = () => (IPAD ? camera(5.408, 44.7445, 12.45) : camera(5.4304, 44.744, 12)), pres = () => (IPAD ? camera(5.433, 44.7425, 14.3) : camera(5.4305, 44.7418, 13.8)), vallon = () => (IPAD ? camera(5.4515, 44.757, 13.95) : camera(5.4495, 44.757, 13.6))
const solo = (min) => sql(`update solo_outings set no_network_until = null, next_check_in_due_at = now() + interval '${min} minutes' where ${sortie};`)
const bouger = () => js("(()=>{const m=[...__r.getModules()].find(([,x])=>/react-native-background-geolocation\\/src\\/index\\.[jt]s$/.test(x.verboseName||''));const d=__r(m[0]);(d.default||d).changePace(true);return 'en mouvement'})()")
const P = {}
P.relancer = relancer
P.connexion = async () => {
	maison(); await relancer()
	await js(`${mod('src/lib/server-profile.ts')}.persistSelection({profileId:'local',offgridAddress:'',localAddress:'http://localhost:3012',customAddress:'',customWebOrigin:'',customMapStyleUrl:''})`); await sleep(0.5); await relancer()
	await tap({ ph: 'Email' }); await type('nina@example.org'); await tap({ ph: 'Mot de passe' }); await type(PASS); await sleep(0.5)
	if (await exists('Se connecter')) await tap('Se connecter', 4)
}
P.fond = async () => { await carte(); await tap('#map-settings-trigger', 1.2); await tap('#map-display-basemap-ign-plan', 1); await tap('#map-display-close', 2) }
/** Après un nouveau semis : la photo de Nina et la réponse, comme dans prises.mjs. */
P.photo = async () => {
	const { API } = await import(join(o.REPO, 'scripts/captures/lib.mjs')), id = randomUUID(), dest = { operationId: op, targetType: 'asset', targetAssetId: moyen }, origin = 'http://localhost:5173'
	const r = await fetch(`${API}/api/auth/sign-in/email`, { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify({ email: 'nina@example.org', password: PASS }) })
	const f = new FormData(); for (const [k, v] of Object.entries({ id, ...dest })) f.set(k, v)
	f.set('file', new File([readFileSync(process.env.PHOTO)], 'fumee.jpg', { type: 'image/jpeg' }))
	const u = await fetch(`${API}/api/message-attachments`, { method: 'POST', body: f, headers: { origin, cookie: r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') } })
	if (!u.ok) throw new Error(`photo : ${u.status} ${await u.text()}`)
	await (await as('nina')).post('message.send', { ...dest, urgent: false, text: 'La fumée vue d’ici.', attachmentIds: [id] })
	await (await as('bastien')).post('message.send', { ...dest, urgent: false, text: 'Merci Nina, très utile !' })
	sql(`update messages set created_at = now() - interval '6 minutes' where operation_id = ${q(op)} and text = 'La fumée vue d’ici.'; update messages set created_at = now() - interval '3 minutes' where operation_id = ${q(op)} and text like 'Merci Nina, très utile%';`)
}
P['01'] = async () => { await carte(); await large(); await sleep(4); await shot('01-carte-massif') }
P['02'] = async () => { await tap({ contains: 'Messages' }, 3); await shot('02-messages-photo') }
P['03'] = async () => { await carte(); await camera(5.4335, 44.7395, 14.2); await sleep(2.5); await tap('#map-add-poi'); await find('#add-poi-all-types', 8); await sleep(1.5); await shot('03-ajouter-un-point'); await tap('#add-poi-close', 1) }
P['04'] = async () => { solo(18); await sleep(16); await carte(); await pres(); await sleep(3.5); await shot('04-sortie-en-solo') }
P['05'] = async () => { solo(-0.2); await carte(); await pres(); await find('Tout va bien ?', 25); await sleep(1.5); await shot('05-check-in'); await tap('#solo-check-in', 1); solo(18) }
P['06'] = async () => { await carte(); await pres(); await sleep(2); await press('#sos-button', 3.4, { gap: 0 }); await shot('06-sos'); await sleep(4); await shot('06b-sos-bandeau') }
P['06-fin'] = async () => { await tap('#sos-lift', 1); await tap('#sos-lift-confirm', 2) }
P['07'] = async () => {
	await carte(); gps(44.757, 5.4447); console.log(await bouger())
	for (let n = 0; n < 40 && !(+sql(`select lat from positions where asset_id = ${q(moyen)} order by captured_at desc limit 1`) > 44.75); n++) await sleep(0.5)
	await vallon(); await tap('#solo-options', 1.2); await tap('#solo-no-network', 1.2); await tap('#solo-absence-120', 0.8); await shot('07b-annoncer-hors-reseau'); await tap('#solo-absence-confirm', 2.5)
	await vallon(); await sleep(3); await shot('07-hors-reseau'); solo(18); maison(); await sleep(4)
}
P['08'] = async () => { await carte(); await pres(); await tap('#map-search-fab', 1); await type('citerne'); await sleep(3); await shot('08-recherche'); await tap('#map-search-collapse', 1) }
P['09'] = async () => { await carte(); await pres(); await tap('#map-settings-trigger', 1.5); await tap('#map-display-basemap-streets', 3); await shot('09-affichage-de-la-carte'); await tap('#map-display-basemap-ign-plan', 1); await tap('#map-display-close', 1) }
P['10'] = async () => { await carte(); await pres(); await tap('#solo-options', 1.2); await tap('#solo-end', 2.5); await tap('#solo-start', 1.5); await tap('#solo-duration-240', 0.6); await tap('#solo-interval-30', 0.6); await tap('#solo-grace-10', 0.8); await shot('10-reglages-sortie-solo'); await tap('#solo-start-confirm', 3) }
P['11'] = async () => {
	await (await as('bastien')).post('poiAssignment.assign', { assetId: moyen, poiId: e.poi.eauSallieres }); await carte(); console.log(await bouger()); await find('#destination-card', 25)
	if (await exists('#route-suggestion-notice')) { const n = await find('#route-suggestion-notice'); await tap([n.x + n.w - 24, n.y + n.h / 2 - 11], 1) }
	await (IPAD ? camera(5.4185, 44.741, 13.9) : camera(5.4185, 44.749, 12.8)); await sleep(5); await shot('11-destination'); await tap('#destination-card-navigate', 8); await shot('11b-navigation')
}
P['11-fin'] = async () => { const d = await (await as('nina')).get('poiAssignment.myCurrent', { operationId: op }); if (d) await (await as('bastien')).post('poiAssignment.unassign', { id: d.id }) }
/** Après 07 : sans mouvement, la position reste dans le vallon. Relancer l'app la ramène. */
P['07-fin'] = async () => { maison(); await relancer() }
P['12'] = async () => { await tap('Moi', 2.5); await shot('12-moi-equipe') }
P['14'] = async () => { const b = await as('bastien'); for (const k of ['valcroissant', 'arbre', 'departJustin']) await b.post('tour.addStop', { assetId: moyen, poiId: e.poi[k] }); await sleep(6); await carte(); if (await exists('#tour-change-notice')) { const n = await find('#tour-change-notice'); await tap([n.x + n.w - 23, n.y + n.h / 2], 1) } await pres(); await sleep(3); await shot('14-tournee') }
P.toucher = async () => tap(process.env.CIBLE, 1)
P.arbre = async () => console.log((await i.tree()).split('\n').filter((l) => /identifier|label/.test(l)).map((l) => l.trim().slice(0, 170)).join('\n'))
for (const n of process.argv.slice(2)) { try { await P[n]() } catch (err) { console.log(n, 'RATÉ', err.message); process.exitCode = 1 } }
process.exit()
