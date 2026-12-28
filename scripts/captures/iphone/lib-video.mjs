// Outils des prises de vue : gestes (par le pilote XCUITest), enregistrement, scène.
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
export const UDID = process.env.UDID ?? '1F8B116D-C495-448C-9EF0-0726DEDAC5EC'
const DIR = process.env.PILOTE_DIR, RAW = process.env.RAW_DIR
export const REPO = process.env.REPO
export const { login, sql, q, along, meters } = await import(join(REPO, 'scripts/captures/lib.mjs'))
export const etat = JSON.parse(readFileSync(join(REPO, 'scripts/captures/etat-massif.json')))
export const PASS = 'veille-du-massif'
export const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000))
export const simctl = (...a) => execFileSync('xcrun', ['simctl', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
let n = Date.now()
export async function cmd(c, timeout = 40) {
	const id = ++n, rep = join(DIR, 'rep.json')
	rmSync(rep, { force: true })
	writeFileSync(join(DIR, 'cmd.tmp'), JSON.stringify({ ...c, n: id })); renameSync(join(DIR, 'cmd.tmp'), join(DIR, 'cmd.json'))
	const end = Date.now() + timeout * 1000
	while (Date.now() < end) {
		if (existsSync(rep)) { const r = JSON.parse(readFileSync(rep, 'utf8')); if (r.n === id) return r }
		await sleep(0.015)
	}
	throw new Error(`le pilote ne répond pas : ${JSON.stringify(c)}`)
}
const sel = (s) => typeof s === 'string' ? (s.startsWith('#') ? { id: s.slice(1) } : { label: s }) : s
export async function find(s, timeout = 5) {
	const r = await cmd({ op: 'find', timeout, ...sel(s) })
	if (!r.ok) throw new Error(`introuvable : ${JSON.stringify(s)} ${r.err ?? ''}`)
	return r
}
export const exists = async (s, timeout = 0) => (await cmd({ op: 'find', timeout, ...sel(s) })).ok
let last = 0
/** Attend que « s » secondes séparent ce geste du précédent. */
const pace = async (s) => { const w = last + s * 1000 - Date.now(); if (w > 0) await sleep(w / 1000) }
export async function tap(s, { gap = 1.1, dx = 0.5, dy = 0.5, timeout = 5 } = {}) {
	const f = Array.isArray(s) ? { x: s[0], y: s[1], w: 0, h: 0 } : await find(s, timeout)
	await pace(gap)
	const r = await cmd({ op: 'tap', x: f.x + f.w * dx, y: f.y + f.h * dy }); last = Date.now()
	if (!r.ok) throw new Error(r.err)
	return f
}
export async function press(s, sec, { gap = 1.1 } = {}) {
	const f = Array.isArray(s) ? { x: s[0], y: s[1], w: 0, h: 0 } : await find(s); await pace(gap)
	const r = await cmd({ op: 'press', x: f.x + f.w / 2, y: f.y + f.h / 2, s: sec }); last = Date.now(); if (!r.ok) throw new Error(r.err)
}
export async function drag(a, b, v = 350, gap = 1.1) { await pace(gap); await cmd({ op: 'drag', x: a[0], y: a[1], x2: b[0], y2: b[1], v }); last = Date.now() }
/** Mot par mot : lettre par lettre, l'aller-retour avec le pilote est trop lent. */
export async function type(text) { for (const w of text.match(/\s*\S+/g)) await cmd({ op: 'type', text: w }); last = Date.now() }
export const tree = async () => (await cmd({ op: 'tree' })).tree
export const gps = (lat, lon) => simctl('location', UDID, 'set', `${lat},${lon}`)
export const clock = () => simctl('status_bar', UDID, 'override', '--time', new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }), '--batteryState', 'discharging', '--batteryLevel', '100', '--wifiBars', '3', '--cellularBars', '4', '--dataNetwork', 'wifi', '--operatorName', '')
/** Enregistre pendant fn : une seconde fixe avant et après. */
export async function film(name, fn) {
	mkdirSync(RAW, { recursive: true }); clock()
	const file = join(RAW, `${name}.mov`)
	const p = spawn('xcrun', ['simctl', 'io', UDID, 'recordVideo', '--codec=h264', '--force', file], { stdio: ['ignore', 'ignore', 'pipe'] })
	await new Promise((ok, ko) => { p.stderr.on('data', (d) => /Recording started/.test(d) && ok()); setTimeout(() => ko(new Error('enregistrement non démarré')), 15000) })
	const t0 = Date.now(); let err
	try { await sleep(1.3); last = Date.now(); await fn((m) => console.log(((Date.now() - t0) / 1000).toFixed(1), m)); await sleep(1.6) } catch (e) { err = e }
	const done = new Promise((r) => p.on('exit', r)); p.kill('SIGINT'); await done
	console.log(`${name} ${((Date.now() - t0) / 1000).toFixed(1)} s${err ? ' RATÉ ' + err.message : ''}`)
	if (err) process.exitCode = 1
}
