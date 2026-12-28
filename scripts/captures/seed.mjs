// Sème la scène dans une instance de développement vide d'elle-même. Rejouable : l'ancienne
// Opération et ses Organisations sont effacées d'abord, les comptes sont gardés. Passe par l'API comme une personne ; le SQL ne
// sert qu'à vieillir les horodatages et à écrire les traces passées.
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { promisify } from 'node:util'
import { API, REPO, along, login, q, sql } from './lib.mjs'
import { ignRoute } from './ors-ign.mjs'
import * as S from './scene.mjs'

const [chief, desk] = S.DESK
const home = S.PEOPLE[chief][1]

if (!/localhost|127\.0\.0\.1/.test(API)) throw new Error('Instance locale seulement.')
if (process.env.DATABASE_URL && !process.env.DATABASE_URL.endsWith(`/${process.env.PG_DB ?? 'navis'}`)) throw new Error('DATABASE_URL et PG_DB ne visent pas la même base.')
const run = promisify(execFile)
const T0 = Date.now()
const iso = (ago) => new Date(T0 - ago * 60000).toISOString()
const mail = (key) => `${key}@${S.DOMAIN}`

// 1. Remise à zéro, puis comptes
const tags = Object.values(S.ORGS).map((o) => q(o.tag)).join(',')
// L'historique des positions ne suit plus ses Moyens ni son Opération : il part le premier.
sql(`delete from asset_position_history where asset_id in (select id from assets where operation_id in (select id from operations where name = ${q(S.OPERATION)})
	or organization_id in (select id from organizations where tag in (${tags})));
delete from operations where name in (${q(S.OPERATION)}, 'Veille d’automne, Glandasse'); -- la seconde vient de preparer-details.mjs
delete from auth_organizations where id in (select better_auth_organization_id from organizations where tag in (${tags}));
delete from organizations where tag in (${tags});
`)
const known = sql(`select email from users where email like '%@${S.DOMAIN}'`).split('\n')
const keys = Object.keys(S.PEOPLE)
const missing = keys.filter((k) => !known.includes(mail(k)))
for (let i = 0; i < missing.length; i += 4) {
	await Promise.all(missing.slice(i, i + 4).map((k) =>
		run('pnpm', ['--filter', '@faufil/api', 'provision:e2e-user', '--email', mail(k), '--password', S.PASSWORD, '--name', S.PEOPLE[k][0]], { cwd: REPO })))
}
const users = Object.fromEntries(sql(`select email, id from users where email like '%@${S.DOMAIN}'`).split('\n').map((l) => { const [e, id] = l.split('|'); return [e.split('@')[0], id] }))
const as = {}
for (const k of keys) as[k] = await login(mail(k), S.PASSWORD)
console.log(`${keys.length} comptes`)

// 2. Organisations, membres
const org = {}
for (const [k, o] of Object.entries(S.ORGS)) org[k] = await as[o.admin].post('organization.create', { name: o.name, tag: o.tag })
sql(`delete from instance_managers where user_id in (${Object.values(users).map(q).join(',')});`)
for (const [k, [, o, role]] of Object.entries(S.PEOPLE)) {
	if (S.ORGS[o].admin === k) continue
	sql(`insert into auth_members (id, organization_id, user_id, role, created_at, organization_role, membership_status)
	values (${q(randomUUID())}, ${q(org[o].betterAuthOrganizationId)}, ${q(users[k])}, 'member', now(), ${q(role ?? 'MEMBER')}, 'ACTIVE');`)
}

// 3. Opération, Équipes, catalogues
const nadia = as[chief], op = (await nadia.post('operation.create', { name: S.OPERATION, owningOrganizationId: org[home].id, type: 'REAL', defaultTeamName: S.TEAMS[0][0] })).id
for (const k in org) if (k !== home) sql(`insert into operation_organizations (id, operation_id, organization_id) values (gen_random_uuid(), ${q(op)}, ${q(org[k].id)});`)
for (const [k, [, o, role]] of Object.entries(S.PEOPLE)) {
	if (k === chief) continue
	sql(`insert into operation_members (id, operation_id, user_id, organization_id, role) values (gen_random_uuid(), ${q(op)}, ${q(users[k])}, ${q(org[o].id)}, ${q(role ?? 'MEMBER')});`)
}
const drop = async (kind) => { for (const t of await nadia.get(`${kind}.list`, { operationId: op })) await nadia.post(`${kind}.delete`, { id: t.id }) }
await drop('poiType'); await drop('zoneType'); await drop('assetType')
const poiType = {}, zoneType = {}, assetType = {}, team = {}, poi = {}, asset = {}
for (const [k, [name, icon, color, dangerous]] of Object.entries(S.POI_TYPES)) poiType[k] = (await nadia.post('poiType.create', { operationId: op, name, icon, color, dangerous })).id
for (const [k, [name, strokeColor, strokeStyle, strokeWidth, fillColor, defaultKind]] of Object.entries(S.ZONE_TYPES)) zoneType[k] = (await nadia.post('zoneType.create', { operationId: op, name, strokeColor, strokeStyle, strokeWidth, fillColor, defaultKind })).id
for (const [k, [name, profile, icon]] of Object.entries(S.ASSET_TYPES)) assetType[k] = (await nadia.post('assetType.create', { operationId: op, name, profile, icon })).id
team[S.TEAMS[0][0]] = (await nadia.get('team.list', { operationId: op }))[0].id
for (const [name, o] of S.TEAMS.slice(1)) team[name] = (await as[S.ORGS[o].admin].post('team.create', { operationId: op, organizationId: org[o].id, name })).id

// 4. Vieillissement : tout ce qu'une étape crée est daté de « ago » minutes avant maintenant.
// Équipes, types et catalogues sont créés la veille, pas pendant l'histoire.
sql(`update log_entries set created_at = created_at - interval '1 day' where operation_id = ${q(op)};`)
let mark = sql('select clock_timestamp()')
const DATED = { log_entries: ['created_at'], messages: ['created_at'], points_of_interest: ['created_at'], zones: ['created_at'], assets: ['created_at'], teams: ['created_at'], assignments: ['created_at', 'started_at'], poi_assignments: ['created_at', 'started_at'] }
let step = 0
async function at(ago, fn) {
	const out = await fn()
	await new Promise((r) => setTimeout(r, 60)) // le Journal s'écrit sans attendre
	step++
	const when = `${q(iso(ago))}::timestamptz + interval '${step % 50} seconds'`
	sql(Object.entries(DATED).map(([t, cols]) =>
		`update ${t} set ${cols.map((c) => `${c} = ${when}`).join(', ')} where operation_id = ${q(op)} and created_at > ${q(mark)};`).join('\n')
		+ `\nupdate poi_assignments set acknowledged_at = ${when} where operation_id = ${q(op)} and acknowledged_at > ${q(mark)};
		update poi_assignments set arrived_at = ${when} where operation_id = ${q(op)} and arrived_at > ${q(mark)};
		update poi_assignments set ended_at = ${when} where operation_id = ${q(op)} and ended_at > ${q(mark)};`)
	mark = sql('select clock_timestamp()')
	return out
}

// 5. Carte : points, zones, calques du parcours
await at(420, async () => {
	for (const [k, [name, type, lon, lat]] of Object.entries(S.POIS)) if (!S.POI_AGO[k]) poi[k] = (await nadia.post('poi.create', { operationId: op, name, poiTypeId: poiType[type], lat, lon })).id
	for (const [name, type, ring] of S.ZONES) await nadia.post('zone.create', { operationId: op, name, zoneTypeId: zoneType[type], geometry: { type: 'Polygon', coordinates: [[...ring, ring[0]]] } })
})
const line = async (points, profile) => (await ignRoute(points, profile)).portions.flatMap((p) => p.steps.flatMap((s) => s.geometry.coordinates))
for (const { features, styleRules, ...layer } of S.LAYERS) {
	const { id } = await nadia.post('layer.create', { operationId: op, ...layer })
	for (const f of features) await nadia.post('layer.createFeature', { layerId: id, name: f.name, geometry: f.at ? { type: 'Point', coordinates: f.at } : { type: 'LineString', coordinates: await line(f.points, f.profile) }, properties: f.properties })
	if (styleRules) await nadia.post('layer.update', { id, styleRules })
}

// 6. Moyens et équipages
const statuses = await nadia.get('assetStatus.list', { operationId: op })
// Sans libellé, le Journal écrit le code anglais du statut.
sql(`update asset_status_definitions set label = case code when 'available' then 'Disponible' when 'en_route' then 'En route' when 'active' then 'Actif' when 'unavailable' then 'Indisponible' else 'Hors service' end where operation_id = ${q(op)};`)
const status = Object.fromEntries(statuses.map((s) => [s.code, s.id]))
await at(300, async () => {
	for (const [k, a] of Object.entries(S.ASSETS)) {
		const o = S.TEAMS.find(([n]) => n === a.team)[1]
		const boss = as[S.ORGS[o].admin]
		asset[k] = (await boss.post('asset.create', { name: a.name, assetTypeId: assetType[a.type], organizationId: org[o].id, operationId: op, teamId: team[a.team], statusId: status.available })).id
		for (const c of a.crew) await boss.post('assignment.assign', { operationId: op, userId: users[c], assetId: asset[k] })
	}
})
await at(S.ACTIVE, () => nadia.post('operation.update', { id: op, status: 'ACTIVE', soloOutingEnabled: true, sosEnabled: true, perimeter: S.PERIMETER }))
sql(`update operations set activated_at = ${q(iso(S.ACTIVE))}, created_at = ${q(iso(60 * 24 * S.CREATED_DAYS))} where id = ${q(op)};`)

// 7. Où est chaque Moyen à chaque minute passée
const tracks = {}
for (const [k, a] of Object.entries(S.ASSETS)) {
	const legs = []
	for (let i = 0; i < a.path.length - 1; i++) {
		const [t0, ...from] = a.path[i], [t1, ...to] = a.path[i + 1]
		const still = from[0] === to[0] && from[1] === to[1]
		const foot = S.ASSET_TYPES[a.type][1] === 'pedestrian' && t0 - t1 > 20
		legs.push({ t0, t1, line: still ? [from, to] : a.straight ? [from, to] : await line([from, to], foot ? 'pedestrian' : 'car'), still })
	}
	const [tz, ...last] = a.path.at(-1)
	legs.push({ t0: tz, t1: 0, line: [last, last], still: true })
	tracks[k] = legs
}
const jitter = (p) => ({ ...p, lon: p.lon + (Math.random() - 0.5) * 6e-5, lat: p.lat + (Math.random() - 0.5) * 4e-5 })
function where(k, ago) {
	const leg = tracks[k].find((l) => ago <= l.t0 && ago >= l.t1) ?? tracks[k][0]
	if (leg.still) return { ...jitter({ lon: leg.line[0][0], lat: leg.line[0][1] }), heading: null, speed: 0 }
	const p = along(leg.line, (leg.t0 - ago) / (leg.t0 - leg.t1 || 1))
	return { ...p, speed: S.ASSETS[k].speed ?? 2 }
}
const report = (k, p) => as[S.ASSETS[k].crew[0]].post('position.report', {
	operationId: op, lat: p.lat, lon: p.lon, accuracy: 6, heading: p.heading, speed: p.speed, batteryLevel: S.ASSETS[k].battery, capturedAt: new Date().toISOString(),
})
const final = {}

// 8. L'histoire, dans l'ordre
const story = []
const add = (ago, fn) => story.push([ago, fn])
const thread = (to) => to === 'all' ? { targetType: 'operation' } : to.startsWith('team:') ? { targetType: 'team', targetTeamId: team[to.slice(5)] } : { targetType: 'asset', targetAssetId: asset[to.slice(6)] }
for (const [ago, who, to, text, urgent] of S.MESSAGES) add(ago, () => as[who].post('message.send', { operationId: op, ...thread(to), text, urgent }))
for (const [ago, who, content, level] of S.LOG) add(ago, () => as[who].post('logEntry.create', { operationId: op, content, visibility: 'OPERATION', level }))
const point = (ago, k) => add(ago, async () => { const [name, type, lon, lat] = S.POIS[k]; poi[k] = (await as[desk].post('poi.create', { operationId: op, name, poiTypeId: poiType[type], lat, lon })).id })
for (const [k, ago] of Object.entries(S.POI_AGO)) point(ago, k)
for (const d of S.ARRIVED) {
	let id
	add(d.ago, async () => { await report(d.asset, where(d.asset, d.ago)); id = (await as[desk].post('poiAssignment.assign', { assetId: asset[d.asset], poiId: poi[d.poi] })).id })
	add(d.ago - 1, () => as[S.ASSETS[d.asset].crew[0]].post('poiAssignment.acknowledge', { id }))
	add(d.ago - d.after, () => as[S.ASSETS[d.asset].crew[0]].post('poiAssignment.markArrived', { id }))
	tracks[d.asset] = [...tracks[d.asset].slice(0, -1).filter((l) => l.t0 > d.ago).map((l) => ({ ...l, t1: Math.max(l.t1, d.ago) })),
		{ t0: d.ago, t1: d.ago - d.after, line: await line([tracks[d.asset].at(-1).line[0], S.POIS[d.poi].slice(2)], 'pedestrian') },
		{ t0: d.ago - d.after, t1: 0, line: [S.POIS[d.poi].slice(2), S.POIS[d.poi].slice(2)], still: true }]
}
for (const d of S.DISPATCHES) {
	let id
	add(d.ago, async () => {
		await report(d.asset, where(d.asset, d.ago))
		id = (await as[desk].post('poiAssignment.assign', { assetId: asset[d.asset], poiId: poi[d.poi] })).id
	})
	add(d.ago - 1, async () => {
		await as[S.ASSETS[d.asset].crew[0]].post('poiAssignment.acknowledge', { id })
		let route
		for (let i = 0; i < 50 && !route; i++) {
			route = (await nadia.get('poiAssignment.listRoutes', { operationId: op })).find((r) => r.poiAssignmentId === id && r.status === 'ok')
			if (!route) await new Promise((r) => setTimeout(r, 200))
		}
		if (!route) throw new Error(`pas d'itinéraire pour ${d.asset}`)
		const g = route.geometry.coordinates
		const here = { ...along(g, d.part), speed: d.speed }
		final[d.asset] = here
		const cut = []
		for (let i = 0; i <= 60; i++) { const p = along(g, (d.part * i) / 60); cut.push([p.lon, p.lat]) }
		tracks[d.asset] = [...tracks[d.asset].slice(0, -1), { t0: d.ago, t1: 0, line: cut }]
	})
	// L'itinéraire et l'heure d'arrivée repartent de la position actuelle.
	add(1.5, async () => { await report(d.asset, final[d.asset]); await nadia.post('poiAssignment.recalculateRoute', { id }) })
}
add(18.5, async () => { for (const [k, list] of Object.entries(S.TOURS)) for (const p of list) await as[desk].post('tour.addStop', { assetId: asset[k], poiId: poi[p] }) })
for (const [k, a] of Object.entries(S.ASSETS)) if (a.pause) add(a.pause, async () => { await report(k, where(k, a.pause)); await as[a.crew[0]].post('asset.setMyStatus', { operationId: op, statusId: status.unavailable }) })
story.sort((x, y) => y[0] - x[0])
for (const [ago, fn] of story) await at(ago, fn)
await nadia.post('operation.setAlertResponders', { operationId: op, userIds: S.RESPONDERS.map((k) => users[k]) }).catch((e) => console.warn('responsables :', e.message))

// 9. Traces passées, positions du moment
const rows = [], raw = []
for (const [k, a] of Object.entries(S.ASSETS)) {
	for (let ago = Math.min(S.ACTIVE, a.path[0][0]); ago > (a.pause ?? 0.4); ago -= 0.1) { // toutes les 6 s, sinon les véhicules coupent les virages
		const p = where(k, ago)
		rows.push(`(gen_random_uuid(), ${q(asset[k])}, ${q(op)}, ${p.lat}, ${p.lon}, ${q(iso(ago))}, ${p.heading ?? 'null'}, ${p.speed}, ${q(iso(ago))})`)
		raw.push(`(gen_random_uuid(), ${q(op)}, ${q(users[a.crew[0]])}, ${q(asset[k])}, ${p.lat}, ${p.lon}, 6, ${p.heading ?? 'null'}, ${p.speed}, ${Math.min(100, Math.round(a.battery + ago / 12))}, ${q(iso(ago))}, ${q(iso(ago))})`)
	}
	final[k] ??= where(k, 0)
}
sql(`delete from asset_position_history where operation_id = ${q(op)};
insert into asset_position_history (id, asset_id, operation_id, lat, lon, computed_at, heading, speed, captured_at) values ${rows.join(',')};
insert into positions (id, operation_id, user_id, asset_id, lat, lon, accuracy, heading, speed, battery_level, captured_at, received_at) values ${raw.join(',')} on conflict do nothing;
delete from log_entries where operation_id = ${q(op)} and created_at < ${q(iso(S.ACTIVE + 20))};
insert into user_flags (user_id, experimental) values (${q(users[chief])}, true) on conflict (user_id) do update set experimental = true;`)

// 10. Position des messages du terrain, sorties en solo, et lecture des messages déjà vus
for (const [k, o] of Object.entries(S.SOLO)) {
	const who = S.ASSETS[k].crew[0]
	await report(k, final[k])
	await as[who].post('soloOuting.start', { operationId: op, plannedDurationMinutes: o.planned, checkInIntervalMinutes: o.every })
	sql(`update solo_outings set started_at = started_at - interval '${o.since} minutes', planned_end_at = planned_end_at - interval '${o.since} minutes', next_check_in_due_at = now() + interval '${o.next} minutes', last_check_in_at = now() - interval '${o.every - o.next} minutes' where operation_id = ${q(op)} and asset_id = ${q(asset[k])};
	update log_entries set created_at = created_at - interval '${o.since} minutes' where operation_id = ${q(op)} and code = 'SOLO_OUTING_STARTED' and created_at > now() - interval '1 minute';`)
}
sql(`update messages m set lat = p.lat, lon = p.lon, captured_at = m.created_at from asset_positions p where p.asset_id = m.target_asset_id and m.operation_id = ${q(op)} and m.author_id not in (${S.DESK.map((d) => q(users[d])).join(', ')});`)
sql(`insert into message_reads (id, message_id, user_id, read_at) select gen_random_uuid(), m.id, om.user_id, m.created_at + interval '40 seconds' from messages m join operation_members om on om.operation_id = m.operation_id where m.operation_id = ${q(op)} and (m.created_at < now() - interval '4 minutes') on conflict do nothing;`)
writeFileSync(S.ETAT, JSON.stringify({ op, asset, poi, users, team, org: Object.fromEntries(Object.entries(org).map(([k, o]) => [k, o.id])), final }, null, 1))
console.log(`Opération ${op}`)
