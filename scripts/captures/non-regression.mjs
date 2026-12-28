// Compare deux versions de l'App Coordination, écran par écran, en tablette, LG et XXL.
// Usage : SCENE=massif node non-regression.mjs <build avant> <build après> [dossier] [filtre, expression régulière]
// Les deux versions lisent les mêmes réponses de l'API, à la même heure : un écart vient du code.
// Un écart arrête le script avec le code 1. Mode d'emploi : README.md, « Non-régression ».
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { API, WEB, login, q, sql } from './lib.mjs'
import { browser, etat, opUrl, session, t } from './pw.mjs'
import { ASSETS, DESK, DOMAIN, PASSWORD, VIEWS } from './scene.mjs'

const [avant, apres, OUT = 'sortie/non-regression', motif] = process.argv.slice(2)
if (!avant || !apres) throw new Error('usage : node non-regression.mjs <build avant> <build après> [dossier] [filtre]')
const only = motif ? new RegExp(motif) : null
// TELEPHONE=1 ajoute les tailles téléphone, pour les captures d'une PR : elles n'entrent pas dans la comparaison habituelle.
// SOMBRE=1 prend toutes les captures en thème sombre.
const TELEPHONES = { telephone: [390, 844], 'telephone-petit': [360, 640] }
const TAILLES = { tablette: [768, 1024], lg: [1024, 768], xxl: [1536, 960], ...(process.env.TELEPHONE ? TELEPHONES : {}) }
const SOMBRE = process.env.SOMBRE ? { style: 'dark', storage: { 'faufil-theme': 'dark' } } : {}
/** Part de pixels différents tolérée : la carte n'est pas dessinée deux fois au pixel près. */
const TOLERANCE = Number(process.env.TOLERANCE ?? 0.0005)
const ESSAIS = Number(process.env.ESSAIS ?? 3)
const FILES = Number(process.env.FILES ?? 4)

const ORG = etat.org.apmd ?? Object.values(etat.org)[0]
const org = (path) => `${WEB}/organizations/${ORG}/${path}`
const admin = (path) => `${WEB}/instance-admin${path}`
const op = (tab) => opUrl(tab, VIEWS.large)
// La fiche recentre la carte sur son Moyen s'il est hors de vue, mais seulement si la carte est déjà montée :
// selon l'ordre d'arrivée, une prise est centrée et l'autre non. Centrée d'avance sur le Moyen, la carte ne bouge jamais.
const fiche = (k, query) => {
	const [lat, lon] = sql(`select lat, lon from asset_positions where asset_id = ${q(etat.asset[k])};`).split('|')
	const zoom = new URLSearchParams(VIEWS.large).get('zoom')
	return `${opUrl('equipes', `lat=${lat}&lon=${lon}&zoom=${zoom}`)}&asset=${etat.asset[k]}${query}`
}
const button = (p, key, vars) => p.getByRole('button', { name: t(key, vars), exact: true }).first()
const item = (p, key) => p.getByRole('menuitem', { name: t(key), exact: true })
const dialog = (p) => p.getByRole('dialog').last()
const row = (p, k) => p.locator(`[data-testid=asset-row][data-asset-id="${etat.asset[k]}"]`)
const rowMenu = async (p, k) => { await row(p, k).hover(); await row(p, k).getByRole('button', { name: t('workspace.equipes.assetRowMenu', { name: ASSETS[k].name }) }).click() }

const poiMenu = async (p, name) => {
	const line = p.locator('.group\\/row').filter({ hasText: name })
	await line.hover()
	await line.getByRole('button', { name: t('workspace.equipes.rowMenu') }).click()
}

const pages = (entries) => Object.fromEntries(entries.map(([name, url]) => [name, { url }]))
const PASSED = sql(`select id from operations where name = 'Veille d’automne, Glandasse' order by id desc limit 1;`)
if (!PASSED) throw new Error('lancer d’abord preparer-details.mjs')
const [agent] = sql(`select id from users where id = ${q(etat.users.nina)};`).split('\n')

const ECRANS = {
	...pages([
		['operation-pilotage', op('equipes')], ['operation-points', op('poi')], ['operation-routage', op('routing')], ['operation-calques', op('calques')],
		['operation-messages', op('messages')], ['operation-fichiers', op('files')], ['operation-journal', op('journal')], ['operation-rejeu', op('timeTravel')],
		...['vue-ensemble', 'general', 'zone', 'participants', 'moyens', 'autorisations', 'securite', 'types-moyens', 'types-poi', 'types-zones'].map((s) => [`parametres-${s}`, opUrl(`parametres/${s}`)]),
		// Les faux moyens n'existent que dans une Opération d'entraînement.
		['parametres-faux-moyens', `${WEB}/operations/${PASSED}/parametres/faux-moyens`],
		['organisations', `${WEB}/organizations`],
		...['operations', 'people', 'models/asset-types', 'models/poi-types', 'models/zone-types', 'models/statuses', 'models/reference-layers', 'identity', 'consumption', 'policies', 'hardware/trackers'].map((s) => [`organisation-${s.replace('/', '-')}`, org(s)]),
		['profil', `${WEB}/profile`], ['mes-operations', `${WEB}/my-operations`], ['page-introuvable', `${WEB}/rien-ici`],
		...['', '/organizations', '/organizations/invitations', '/operations', '/users', '/field-supervision', '/journal/feedback', '/journal/actions', '/journal/registry', '/access/agents', '/access/applications', '/access/api-keys', '/server', '/server/data'].map((s) => [`instance${s.replaceAll('/', '-') || '-accueil'}`, admin(s)]),
		['instance-fiche-organisation', admin(`/organizations/${ORG}`)], ['instance-fiche-operation', admin(`/operations/${etat.op}`)],
		['instance-fiche-journal', admin(`/operations/${etat.op}/journal`)], ['instance-fiche-personne', admin(`/users/${agent}`)],
	]),
	// Sans session
	...Object.fromEntries([['connexion', '/login'], ['mot-de-passe', '/reset-password'], ['installation', '/setup'], ['invitation', '/invitations/inconnue'], ['invitation-organisation', '/org-invite/inconnue'], ['sans-acces', '/no-command-access']].map(([n, u]) => [n, { url: `${WEB}${u}`, sortie: true }])),
	'lien-public': { sortie: true, url: () => `${WEB}/p/${PASSED}#${sql(`select secret from operation_public_links where operation_id = ${q(PASSED)} limit 1;`)}` },
	// États ouverts
	'pilotage-sombre': { url: op('equipes'), style: 'dark', storage: { 'faufil-theme': 'dark' } },
	'pilotage-compact': { url: op('equipes'), storage: { 'faufil-coordination-compact': 'true' } },
	'pilotage-menu-replie': { url: op('equipes'), storage: { 'faufil-rail-expanded': 'false' } },
	'pilotage-filtres': { url: op('equipes'), act: (p) => button(p, 'workspace.equipes.filters').click() },
	'pilotage-edition': { url: op('equipes'), act: (p) => button(p, 'common.edit').click() },
	'pilotage-selection': { url: op('equipes'), act: async (p) => { for (const k of ['justin', 'bret']) await row(p, k).click() } },
	'pilotage-fiche-moyen': { url: fiche('justin', '') },
	'pilotage-fiche-personne': { url: fiche('justin', `&person=${etat.users.etienne}`) },
	'pilotage-menu-moyen': { url: op('equipes'), act: (p) => rowMenu(p, 'romeyer') },
	'pilotage-envoyer-vers-un-poi': { url: op('equipes'), act: async (p) => { await rowMenu(p, 'vtt'); await item(p, 'workspace.equipes.sendToPoi').click(); await dialog(p).waitFor() } },
	'pilotage-ajouter-des-personnes': { url: op('equipes'), act: async (p) => { await button(p, 'workspace.addPeople.title').click(); await dialog(p).waitFor() } },
	'carte-reglages': { url: op('equipes'), act: (p) => p.getByRole('button', { name: t('workspace.map.settings') }).click() },
	'conversation-ouverte': { url: op('messages'), act: (p) => p.getByText('Binôme Laval', { exact: true }).first().click() },
	'routage-nouveau': { url: op('routing'), act: (p) => button(p, 'workspace.routing.newRouting').click() },
	'calques-ajouter': { url: op('calques'), act: (p) => button(p, 'workspace.layersPanel.add').click() },
	'journal-filtres': { url: op('journal'), act: (p) => p.getByRole('button', { name: t('workspace.journal.filter.button') }).first().click() },
	'parametres-creer-un-moyen': { url: opUrl('parametres/moyens'), act: async (p) => { await button(p, 'assets.create').click(); await dialog(p).waitFor() } },
	'parametres-exporter': { url: opUrl('parametres/general'), act: async (p) => { await button(p, 'workspace.parametres.export.open').click(); await dialog(p).waitFor() } },
	'parametres-creer-un-type': { url: opUrl('parametres/types-poi'), act: async (p) => { await button(p, 'poiTypes.create').click(); await dialog(p).waitFor() } },
	'menu-du-compte': { url: `${WEB}/organizations`, act: (p) => p.getByRole('button', { name: 'Claire Vernet' }).click() },
	'organisation-creer-une-operation': { url: org('operations'), act: async (p) => { await button(p, 'operations.create').click(); await p.waitForTimeout(500) } },
	'points-fiche': { url: op('poi'), act: async (p) => { await poiMenu(p, 'Chute de pierres'); await item(p, 'common.edit').click(); await dialog(p).waitFor() } },
	'points-fiche-zone': { url: op('poi'), act: async (p) => { await poiMenu(p, 'Feu interdit'); await item(p, 'common.edit').click(); await dialog(p).waitFor() } },
	'routage-menu-tournee': { url: op('routing'), act: (p) => p.getByTestId('tour-card').first().getByRole('button', { name: new RegExp(t('workspace.routing.tourActions').split('{')[0]) }).click() },
	'calques-style': { url: op('calques'), act: async (p) => { await p.getByRole('button', { name: t('workspace.layersPanel.row.menu', { name: 'Circuits de veille' }) }).click(); await item(p, 'workspace.layersPanel.menu.settings').click() } },
	'parametres-cloturer': { url: opUrl('parametres/general'), act: (p) => p.getByRole('button', { name: t('workspace.parametres.steps.advance.ACTIVE') }).click() },
	// En dernier : l'Alerte resterait affichée sur les autres écrans.
	'pilotage-alerte': { url: op('equipes'), alerte: true },
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json', '.txt': 'text/plain' }
/** Un fichier du build, ou index.html pour une adresse de l'app. */
function fichier(build, { pathname }) {
	const demande = join(build, pathname)
	const path = existsSync(demande) && statSync(demande).isFile() ? demande : join(build, 'index.html')
	return { body: readFileSync(path), contentType: TYPES[extname(path)] ?? 'application/octet-stream' }
}
/** Sert un build à l'adresse de l'app, et rejoue les réponses du réseau déjà reçues par l'autre version. */
async function brancher(ctx, build, reponses) {
	await ctx.route('**/*', async (route) => {
		const req = route.request(), url = new URL(req.url())
		if (url.origin === new URL(WEB).origin) return route.fulfill(fichier(build, url))
		// Le direct (SSE) reste en attente : aucune position ne bouge entre les deux prises.
		if (req.resourceType() === 'eventsource' || /text\/event-stream/.test(req.headers().accept ?? '')) return
		const key = createHash('sha1').update(`${req.method()} ${req.url()} ${req.postData() ?? ''}`).digest('hex')
		const connue = reponses.get(key)
		if (connue) return route.fulfill(connue)
		try {
			const r = await route.fetch({ timeout: 20000 })
			const reponse = { status: r.status(), headers: r.headers(), body: await r.body() }
			delete reponse.headers['content-encoding']; delete reponse.headers['content-length']; delete reponse.headers['transfer-encoding']
			reponses.set(key, reponse)
			await route.fulfill(reponse)
		} catch { await route.abort().catch(() => {}) }
	})
}

async function prendre(name, taille, build, reponses, heure) {
	const { url, act, sortie, alerte: _, style = 'positron', storage } = { ...ECRANS[name], ...SOMBRE }, [width, height] = TAILLES[taille]
	const p = await session({ width, height, scale: 1, style, storage, connexion: sortie ? null : connexion })
	try {
		const ctx = p.context()
		await brancher(ctx, build, reponses)
		await p.clock.setFixedTime(heure)
		await p.goto(typeof url === 'function' ? url() : url)
		await p.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}' })
		await p.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})
		await p.waitForTimeout(1200)
		if (act) { await act(p); await p.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(700) }
		await p.mouse.move(width - 2, height - 2)
		await p.waitForTimeout(300)
		// Un marqueur peut rester posé entre deux pixels : MapLibre l'arrondit seulement à la fin d'un mouvement.
		const photo = async () => {
			await p.evaluate(async () => {
				const image = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
				const poses = [...document.querySelectorAll('.maplibregl-marker')].filter((m) => /\d\.\d+px/.test(m.style.transform))
				if (!poses.length) return
				// Caché puis montré : sinon le navigateur garde l'ancien dessin, flou d'une fraction de pixel.
				for (const m of poses) m.style.display = 'none'
				await image()
				for (const m of poses) {
					m.style.transform = m.style.transform.replace(/translate\((-?[\d.]+)px, (-?[\d.]+)px\)/, (_, x, y) => `translate(${Math.round(x)}px, ${Math.round(y)}px)`)
					m.style.display = ''
				}
				await image()
			})
			return p.screenshot()
		}
		// Même image deux fois de suite : la carte et ses étiquettes sont posées.
		let image = await photo()
		for (let i = 0; i < 8; i++) { await p.waitForTimeout(400); const suivante = await photo(); if (suivante.equals(image)) break; image = suivante }
		return image
	} finally { await p.context().close() }
}

let juge
/** Nombre de pixels différents, et une image où ils sont en rouge. */
async function comparer(a, b) {
	if (a.equals(b)) return { ecart: 0 }
	const lire = (x) => `data:image/png;base64,${x.toString('base64')}`
	const r = await juge.evaluate(async ([ua, ub]) => {
		const charge = async (u) => { const i = new Image(); i.src = u; await i.decode(); return i }
		const [ia, ib] = await Promise.all([charge(ua), charge(ub)])
		const c = new OffscreenCanvas(ia.width, ia.height), g = c.getContext('2d', { willReadFrequently: true })
		const pixels = (i) => { g.clearRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height) }
		const da = pixels(ia), db = pixels(ib)
		let n = 0
		for (let i = 0; i < da.data.length; i += 4) {
			const d = Math.max(Math.abs(da.data[i] - db.data[i]), Math.abs(da.data[i + 1] - db.data[i + 1]), Math.abs(da.data[i + 2] - db.data[i + 2]))
			if (d > 24) { n++; da.data.set([220, 0, 0, 255], i) } else for (let k = 0; k < 3; k++) da.data[i + k] = 255 - (255 - da.data[i + k]) * 0.3
		}
		g.putImageData(da, 0, 0)
		const bytes = new Uint8Array(await (await c.convertToBlob()).arrayBuffer())
		let s = ''
		for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192))
		return { ecart: n / (c.width * c.height), image: btoa(s) }
	}, [lire(a), lire(b)])
	return { ecart: r.ecart, image: Buffer.from(r.image, 'base64') }
}

// État de la scène : positions fraîches, aucune Alerte, un lien public sur l'Opération passée.
const CAUX = `operation_id = ${q(etat.op)} and asset_id = ${q(etat.asset.caux)}`
const calme = () => sql(`delete from alerts where operation_id = ${q(etat.op)};
	update solo_outings set next_check_in_due_at = now() + interval '55 minutes' where operation_id = ${q(etat.op)} and ended_at is null;
	update asset_positions set last_captured_at = now(); update trackers set last_seen_at = now();`)
calme()
const dejaGestionnaire = sql(`select 1 from instance_managers where user_id = ${q(etat.users[DESK[0]])};`)
sql(`insert into instance_managers (user_id) values (${q(etat.users[DESK[0]])}) on conflict do nothing; update operations set type = 'TRAINING' where id = ${q(PASSED)};`)
if (!sql(`select 1 from operation_public_links where operation_id = ${q(PASSED)};`)) await (await login(`${DESK[0]}@${DOMAIN}`, PASSWORD)).post('operationPublicLink.create', { operationId: PASSED, label: 'Mairie du village' })

const heure = new Date()
// Une seule connexion pour toutes les prises : chacune s'écrit au Journal.
const premiere = await session()
const connexion = await premiere.context().storageState()
await premiere.context().close()
juge = await (await browser.newContext()).newPage()
for (const d of ['avant', 'apres', 'ecarts']) mkdirSync(join(OUT, d), { recursive: true })
const lignes = []
async function passer(name, taille) {
	const fichier = `${name}--${taille}.png`, reponses = new Map()
	try {
		let a, b, ecart, image, essais = 0
		// Un vrai écart revient à chaque essai. Une étiquette de carte placée autrement, non.
		for (let essai = 0; essai < ESSAIS && !(ecart <= TOLERANCE); essai++) {
			essais++
			reponses.clear()
			a = await prendre(name, taille, resolve(avant), reponses, heure)
			b = await prendre(name, taille, resolve(apres), reponses, heure);
			({ ecart, image } = await comparer(a, b))
		}
		writeFileSync(join(OUT, 'avant', fichier), a)
		writeFileSync(join(OUT, 'apres', fichier), b)
		const pareil = ecart <= TOLERANCE
		if (!pareil) writeFileSync(join(OUT, 'ecarts', fichier), image)
		lignes.push({ ecran: name, taille, ecart, essais, resultat: pareil ? 'pareil' : 'ÉCART' })
		if (!pareil) console.log('ÉCART', name, taille, `${(ecart * 100).toFixed(3)} %`)
	} catch (e) { lignes.push({ ecran: name, taille, resultat: 'RATÉ' }); console.log('RATÉ', name, taille, e.message.split('\n').slice(0, 3).join(' ')) }
}
const file = Object.keys(ECRANS).flatMap((n) => Object.keys(TAILLES).map((s) => [n, s])).filter(([n, s]) => !only || only.test(`${n}--${s}`))
const lancer = async (liste) => { let i = 0; await Promise.all(Array.from({ length: FILES }, async () => { while (i < liste.length) await passer(...liste[i++]) })) }
try {
	await lancer(file.filter(([n]) => !ECRANS[n].alerte))
	const alertes = file.filter(([n]) => ECRANS[n].alerte)
	if (alertes.length) {
		sql(`update solo_outings set next_check_in_due_at = now() - make_interval(mins => grace_minutes + 1) where ${CAUX};`)
		for (let i = 0; i < 80 && !sql(`select 1 from alerts where ${CAUX};`); i++) await new Promise((r) => setTimeout(r, 1000))
		await lancer(alertes)
	}
} finally {
	calme()
	sql(`update operations set type = 'REAL' where id = ${q(PASSED)};`)
	if (!dejaGestionnaire) sql(`delete from instance_managers where user_id = ${q(etat.users[DESK[0]])};`)
	await browser.close()
}
lignes.sort((a, b) => a.ecran.localeCompare(b.ecran) || a.taille.localeCompare(b.taille))
writeFileSync(join(OUT, 'resultat.json'), JSON.stringify(lignes, null, 1))
const nombre = (r) => lignes.filter((l) => l.resultat === r).length
console.log(`${lignes.length} comparaisons : ${nombre('pareil')} pareilles, ${nombre('ÉCART')} écarts, ${nombre('RATÉ')} ratées`)
process.exit(nombre('pareil') === lignes.length ? 0 : 1)
