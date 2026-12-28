// Outils des captures Android : gestes par adb, éléments par uiautomator (les testID sont des resource-id), JS de l'app par Metro.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
export const REPO = process.env.REPO, SERIE = process.env.SERIE ?? 'emulator-5580', APP = 'com.navisfield.debug'
if (!SERIE.startsWith('emulator-')) throw new Error('Émulateur seulement, jamais un vrai téléphone.')
export const { login, sql, q } = await import(join(REPO, 'scripts/captures/lib.mjs'))
export const etat = () => JSON.parse(readFileSync(join(REPO, 'scripts/captures/etat-massif.json')))
export const PASS = 'veille-du-massif'
export const as = (k) => login(`${k}@example.org`, PASS)
export const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000))
export const adb = (...a) => execFileSync(process.env.ADB ?? 'adb', ['-s', SERIE, ...a], { encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'pipe'] })
export const sh = (c) => adb('shell', c)
export const gps = (lat, lon) => adb('emu', 'geo', 'fix', String(lon), String(lat))

/** Évalue une expression dans l'app (build de développement). */
export async function js(expression) {
	const pages = await (await fetch('http://localhost:8097/json/list')).json()
	const page = pages.filter((p) => p.appId === APP && (({ iphone: /Pro Max/, ipad: /captures iPad/ })[process.env.APPAREIL] ?? /sdk_gphone/).test(p.deviceName)).at(-1)
	if (!page) throw new Error("l'app n'est pas reliée à Metro")
	const ws = new WebSocket(page.webSocketDebuggerUrl, { headers: { origin: 'http://localhost:8097' } })
	return new Promise((ok, ko) => {
		const t = setTimeout(() => { ws.close(); ko(new Error('JS sans réponse')) }, 8000)
		ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, returnByValue: true } }))
		ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id !== 1) return; clearTimeout(t); ws.close(); const r = d.result; r?.exceptionDetails ? ko(new Error(JSON.stringify(r.exceptionDetails).slice(0, 600))) : ok(r?.result?.value) }
		ws.onerror = (e) => { clearTimeout(t); ko(new Error(e.message)) }
	})
}
/** Le module de l'app dont le chemin finit par « fin ». */
export const mod = (fin) => `(()=>{const m=[...__r.getModules()].find(([,x])=>(x.verboseName||'').endsWith(${JSON.stringify(fin)}));if(!m)throw new Error('module absent : ${fin}');return __r(m[0])})()`

const attr = (s, k) => (s.match(new RegExp(` ${k}="([^"]*)"`))?.[1] ?? '').replaceAll('&#10;', '\n').replaceAll('&quot;', '"').replaceAll('&apos;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&')
export function ui() {
	for (let i = 0; i < 4; i++) {
		try {
			const xml = sh('uiautomator dump /data/local/tmp/ui.xml >/dev/null 2>&1; cat /data/local/tmp/ui.xml; rm -f /data/local/tmp/ui.xml')
			const nodes = [...xml.matchAll(/<node [^>]*>/g)].map(([s]) => {
				const [x1, y1, x2, y2] = attr(s, 'bounds').match(/-?\d+/g).map(Number)
				return { id: attr(s, 'resource-id'), text: attr(s, 'text'), desc: attr(s, 'content-desc'), hint: attr(s, 'hint'), cls: attr(s, 'class'), pkg: attr(s, 'package'), x1, y1, x2, y2 }
			})
			if (nodes.some((n) => n.pkg === 'com.google.android.gms')) { back(); execFileSync('sleep', ['1']); continue }
			if (nodes.length) return nodes
		} catch {}
	}
	throw new Error('écran illisible par uiautomator')
}
/** '#id' ou '/regex/' ou un texte exact (texte ou description). */
const match = (s) => (n) => s instanceof RegExp ? s.test(n.text) || s.test(n.desc) : s.startsWith('#') ? n.id === s.slice(1) : n.text === s || n.desc === s
export async function find(s, timeout = 12) {
	const end = Date.now() + timeout * 1000
	do { const n = ui().filter(match(s)).at(-1); if (n) return n; await sleep(0.2) } while (Date.now() < end)
	throw new Error(`introuvable : ${s}`)
}
export const exists = (s) => ui().some(match(s))
export async function tap(s, after = 0.5) {
	const n = Array.isArray(s) ? { x1: s[0], x2: s[0], y1: s[1], y2: s[1] } : await find(s)
	sh(`input tap ${Math.round((n.x1 + n.x2) / 2)} ${Math.round((n.y1 + n.y2) / 2)}`); await sleep(after); return n
}
export const swipe = (a, b, ms = 400) => sh(`input swipe ${a.join(' ')} ${b.join(' ')} ${ms}`)
/** Place la caméra de la carte par sa référence React : cadrage exact et rejouable. */
export const camera = (lon, lat, zoom) => js(`(()=>{const h=__REACT_DEVTOOLS_GLOBAL_HOOK__;const vus=[];let fait=null
const voir=(f)=>{while(f&&!fait){const r=f.ref;if(r&&r.current&&typeof r.current.jumpTo==='function'){fait=r.current;return}voir(f.child);f=f.sibling}}
for(const id of h.renderers.keys())for(const root of h.getFiberRoots(id))voir(root.current)
if(!fait)return 'caméra introuvable';fait.jumpTo({center:[${lon},${lat}],zoom:${zoom},bearing:0,pitch:0});return 'ok'})()`)
/** « input text » ne prend que l'ASCII. */
export const type = (t) => sh(`input text '${t.replaceAll(' ', '%s')}'`)
export const back = () => sh('input keyevent 4')

/** Barre d'état : heure du moment, réseau et batterie pleins, aucune notification. */
export function statusBar() {
	const now = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: process.env.FUSEAU ?? 'Asia/Bangkok' }).replace(':', '')
	const d = (x) => `am broadcast -a com.android.systemui.demo -e command ${x} >/dev/null`
	sh(['settings put global sysui_demo_allowed 1', d('enter'), d(`clock -e hhmm ${now}`), d('battery -e level 100 -e plugged false -e powersave false'),
		d('network -e wifi show -e level 4 -e fully true'), d('network -e mobile hide'),
		d('notifications -e visible false'), d('status -e volume hide -e bluetooth hide -e location hide -e alarm hide -e zen hide -e mute hide')].join('; '))
}
export const SORTIE = process.env.SORTIE ?? join(REPO, 'sortie-captures/android/fr')
export function shot(name) {
	statusBar(); if (sh('dumpsys window | grep mCurrentFocus').includes('google.android.gms')) throw new Error(`${name} : la demande de Google est à l'écran`)
	mkdirSync(SORTIE, { recursive: true })
	const png = execFileSync(process.env.ADB ?? 'adb', ['-s', SERIE, 'exec-out', 'screencap', '-p'], { maxBuffer: 1e8 })
	const file = join(SORTIE, `${name}.png`); writeFileSync(file, png); console.log('image', name); return file
}
/** Google propose sa « précision de la localisation » au démarrage : on refuse, par Retour. */
export async function refuser() { for (let i = 0; i < 12; i++) { if (sh('dumpsys window | grep mCurrentFocus').includes('LocationSettingsChecker')) { back(); await sleep(1); return } await sleep(0.5) } }
/** Relance l'app ; coupe LogBox et le menu de développement. */
export async function relancer() {
	sh(`am force-stop ${APP}; am start -n ${APP}/com.navisfield.MainActivity >/dev/null`)
	for (let i = 0; i < 40; i++) {
		await sleep(0.7)
		try { const r = await js(`(()=>{const d=${mod('LogBox/Data/LogBoxData.js')};d.setDisabled(true);d.clear();return d.isDisabled()})()`); if (r) { await refuser(); return } } catch {}
	}
	throw new Error("l'app ne démarre pas")
}
if (process.argv[1] === import.meta.filename) {
	const [, , c, ...a] = process.argv
	if (c === 'ui') for (const n of ui()) { if (n.id || n.text || n.desc) console.log([n.id && `#${n.id}`, n.text, n.desc && `(${n.desc})`, `${n.x1},${n.y1}-${n.x2},${n.y2}`].filter(Boolean).join(' | ')) }
	else if (c === 'js') console.log(await js(a[0]))
	else if (c === 'tap') await tap(a[0].includes(',') ? a[0].split(',').map(Number) : a[0])
	else if (c === 'relancer') await relancer()
}
