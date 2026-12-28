// Ajoute à la scène ce que les captures de détail montrent : trois personnes pas encore invitées
// et une opération passée dont on reprend les moyens. À lancer une fois après `seed.mjs`.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { API, REPO, WEB, login, q, sql } from './lib.mjs'
import { etat } from './etat.mjs'
import { browser } from './pw.mjs'
import { DESK, DOMAIN, PASSWORD } from './scene.mjs'

const chief = await login(`${DESK[0]}@${DOMAIN}`, PASSWORD)
const organizationId = Object.values(etat.org)[0]
for (const [key, name] of [['lucie', 'Lucie Ferrand'], ['simon', 'Simon Roche'], ['awa', 'Awa Diallo']]) {
	const email = `${key}@${DOMAIN}`
	if (!sql(`select 1 from users where email = ${q(email)}`)) execFileSync('pnpm', ['--filter', '@faufil/api', 'provision:e2e-user', '--email', email, '--password', PASSWORD, '--name', name], { cwd: REPO })
	sql(`insert into auth_members (id, organization_id, user_id, role, created_at, organization_role, membership_status)
	select ${q(randomUUID())}, o.better_auth_organization_id, u.id, 'member', now(), 'MEMBER', 'ACTIVE' from organizations o, users u
	where o.id = ${q(organizationId)} and u.email = ${q(email)} and not exists (select 1 from auth_members m where m.organization_id = o.better_auth_organization_id and m.user_id = u.id);`)
}
const NAME = 'Veille d’automne, Glandasse'
if (!sql(`select 1 from operations where name = ${q(NAME)}`)) {
	const { id } = await chief.post('operation.create', { name: NAME, owningOrganizationId: organizationId, type: 'REAL', defaultTeamName: 'Patrouilles' })
	const patrouilles = (await chief.get('team.list', { operationId: id }))[0].id
	const vehicules = (await chief.post('team.create', { operationId: id, organizationId, name: 'Véhicules' })).id
	const types = await chief.get('assetType.list', { operationId: id })
	const pied = await chief.post('assetType.create', { operationId: id, name: 'Patrouille à pied', profile: 'pedestrian', icon: 'Footprints' })
	const auto = await chief.post('assetType.create', { operationId: id, name: '4x4', profile: 'vehicle', icon: 'CarFront' })
	for (const type of types) await chief.post('assetType.delete', { id: type.id })
	const statusId = (await chief.get('assetStatus.list', { operationId: id })).find((s) => s.code === 'available').id
	for (const [name, type, teamId] of [['Patrouille Archiane', pied, patrouilles], ['Patrouille Valcroissant', pied, patrouilles], ['Patrouille Pré Peyret', pied, patrouilles], ['4x4 Die', auto, vehicules], ['4x4 Châtillon', auto, vehicules]])
		await chief.post('asset.create', { name, assetTypeId: type.id, organizationId, operationId: id, teamId, statusId })
	sql(`update operations set created_at = now() - interval '62 days' where id = ${q(id)};`)
}
// Des fichiers dans les Messages : photos aériennes de l'IGN, « prises » par le drone, et une fiche.
const CACHE = new URL('cache/', import.meta.url).pathname
mkdirSync(CACHE, { recursive: true })
for (const [name, layer, bbox, height] of [
	['bois-de-laval', 'ORTHOIMAGERY.ORTHOPHOTOS', '5.4405,44.7165,5.4461,44.7195', 1200], ['col-des-caux', 'ORTHOIMAGERY.ORTHOPHOTOS', '5.4580,44.7190,5.4617,44.7210', 1200],
	['piste-de-justin', 'ORTHOIMAGERY.ORTHOPHOTOS', '5.3560,44.7370,5.3616,44.7400', 1200], ['carte-ancienne', 'GEOGRAPHICALGRIDSYSTEMS.ETATMAJOR40', '5.40,44.705,5.46,44.735', 1120],
]) {
	if (existsSync(`${CACHE}${name}.jpg`)) continue
	const res = await fetch(`https://data.geopf.fr/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=${layer}&STYLES=&FORMAT=image/jpeg&CRS=CRS:84&BBOX=${bbox}&WIDTH=1600&HEIGHT=${height}`)
	if (!res.ok) throw new Error(`photo ${name} : ${res.status}`)
	writeFileSync(`${CACHE}${name}.jpg`, Buffer.from(await res.arrayBuffer()))
}
if (!existsSync(`${CACHE}consignes.pdf`)) {
	const page = await browser.newPage()
	await page.setContent('<body style="font:16px sans-serif;padding:40px"><h1>Consignes de veille</h1><p>Vent du nord, sol sec. Signaler toute fumée à la coordination.</p>')
	await page.pdf({ path: `${CACHE}consignes.pdf`, format: 'A4' })
}
async function attach(who, target, file, type) {
	const res = await fetch(`${API}/api/auth/sign-in/email`, { method: 'POST', headers: { 'content-type': 'application/json', origin: WEB }, body: JSON.stringify({ email: `${who}@${DOMAIN}`, password: PASSWORD }) })
	const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ')
	const form = new FormData(), id = randomUUID()
	for (const [k, v] of Object.entries({ id, operationId: etat.op, ...target })) form.set(k, v)
	form.set('file', new File([readFileSync(CACHE + file)], file, { type }))
	const sent = await fetch(`${API}/api/message-attachments`, { method: 'POST', headers: { cookie, origin: WEB }, body: form })
	if (!sent.ok) throw new Error(`${file} : ${sent.status} ${await sent.text()}`)
	return id
}
if (!sql(`select 1 from message_attachments where operation_id = ${q(etat.op)} limit 1`)) {
	const drone = { targetType: 'asset', targetAssetId: etat.asset.drone }
	for (const [who, target, files, text, ago] of [
		['claire', { targetType: 'operation' }, ['consignes.pdf'], 'Les consignes du jour.', 240],
		['ivan', drone, ['piste-de-justin.jpg'], 'La piste de Justin est dégagée.', 96],
		['ivan', drone, ['bois-de-laval.jpg', 'col-des-caux.jpg'], 'Vues du drone : le bois de Laval, puis le col des Caux.', 11],
	]) {
		const attachmentIds = []
		for (const file of files) attachmentIds.push(await attach(who, target, file, file.endsWith('pdf') ? 'application/pdf' : 'image/jpeg'))
		const input = { operationId: etat.op, targetType: target.targetType, targetId: target.targetAssetId ?? null, targetAssetId: target.targetAssetId, text, attachmentIds, ...(who === 'ivan' && { lat: etat.final.drone.lat, lon: etat.final.drone.lon, capturedAt: new Date().toISOString() }) }
		const { id } = await (await login(`${who}@${DOMAIN}`, PASSWORD)).post('message.send', input)
		sql(`update messages set created_at = now() - interval '${ago} minutes', captured_at = captured_at - interval '${ago} minutes' where id = ${q(id)};`)
	}
}
// Trois Moyens n'ont pas encore lu le message du matin.
sql(`delete from message_reads where user_id in (${['mila', 'nina', 'louis'].map((k) => q(etat.users[k]))}) and message_id in (select id from messages where operation_id = ${q(etat.op)} and target_type = 'operation');`)
// Sans libellé choisi, un statut s'affiche dans la langue de la prise.
sql(`update asset_status_definitions set label = null where operation_id = ${q(etat.op)};`)
await browser.close()
console.log('prêt')
