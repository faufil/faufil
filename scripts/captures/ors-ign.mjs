// Cale d'itinéraire et de recherche pour les captures : répond comme openrouteservice (:8082/ors)
// et Photon (:2322), avec les services publics de l'IGN (data.geopf.fr) derrière.
// Les réponses sont gardées dans cache/, pour rejouer la même scène sans réseau.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const CACHE = join(dirname(fileURLToPath(import.meta.url)), 'cache')
mkdirSync(CACHE, { recursive: true })

let queue = Promise.resolve()
export async function ign(url) {
	const file = join(CACHE, `${createHash('sha1').update(url).digest('hex')}.json`)
	if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'))
	// L'IGN limite à 5 requêtes par seconde.
	const turn = queue.then(() => new Promise((r) => setTimeout(r, 220)))
	queue = turn
	await turn
	const res = await fetch(url)
	if (!res.ok) throw new Error(`IGN ${res.status} ${await res.text()}`)
	const body = await res.json()
	writeFileSync(file, JSON.stringify(body))
	return body
}

export async function ignRoute(points, profile) {
	const [start, ...rest] = points
	const end = rest.pop()
	const p = new URLSearchParams({
		resource: 'bdtopo-osrm', start: start.join(','), end: end.join(','), profile, getSteps: 'true',
	})
	if (rest.length) p.set('intermediates', rest.map((c) => c.join(',')).join('|'))
	return ign(`https://data.geopf.fr/navigation/itineraire?${p}`)
}

const lineOf = (route) => route.portions.flatMap((p) => p.steps.flatMap((s) => s.geometry.coordinates))
const inside = ([x, y], ring) => ring.reduce((odd, [x2, y2], i) => {
	const [x1, y1] = ring.at(i - 1)
	return y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1 ? !odd : odd
}, false)
/** L'IGN ne sait pas éviter une zone : on passe par un sommet écarté de la zone, au plus court. */
async function avoidingRoute(points, profile, avoid) {
	const direct = await ignRoute(points, profile)
	const rings = !avoid ? [] : (avoid.type === 'MultiPolygon' ? avoid.coordinates : [avoid.coordinates]).map((p) => p[0])
	const hit = rings.filter((r) => meters(r[0], r[Math.floor(r.length / 2)]) > 200 && lineOf(direct).some((c) => inside(c, r)) && !points.some((c) => inside(c, r)))
	if (!hit.length) return direct
	const vias = hit.flatMap((r) => { const c = [0, 1].map((k) => r.reduce((s, p) => s + p[k], 0) / r.length); return r.slice(1).map((p) => p.map((v, k) => c[k] + (v - c[k]) * 1.3)) })
	const routes = await Promise.all(vias.map((v) => ignRoute([points[0], v, points.at(-1)], profile).catch(() => null)))
	return routes.filter((r) => r && !lineOf(r).some((c) => hit.some((ring) => inside(c, ring)))).sort((a, b) => a.duration - b.duration)[0] ?? direct
}

const TURN = { left: 0, right: 1, 'sharp left': 2, 'sharp right': 3, 'slight left': 4, 'slight right': 5, straight: 6, uturn: 9 }
function orsType({ type, modifier } = {}) {
	if (type === 'arrive') return 10
	if (type === 'depart') return 11
	if (/roundabout|rotary/.test(type ?? '')) return 7
	return TURN[modifier] ?? 6
}

function toOrs(route) {
	const coordinates = []
	const wayPoints = [0]
	const segments = []
	for (const portion of route.portions) {
		const steps = []
		for (const step of portion.steps) {
			const from = Math.max(0, coordinates.length - 1)
			const c = step.geometry.coordinates
			coordinates.push(...(coordinates.length ? c.slice(1) : c))
			steps.push({
				type: orsType(step.instruction), instruction: '', name: step.attributes?.name || '-',
				distance: step.distance, duration: step.duration, way_points: [from, coordinates.length - 1],
			})
		}
		wayPoints.push(coordinates.length - 1)
		segments.push({ distance: portion.distance, duration: portion.duration, steps })
	}
	return {
		type: 'FeatureCollection',
		features: [{
			type: 'Feature', geometry: { type: 'LineString', coordinates },
			properties: { summary: { distance: route.distance, duration: route.duration }, segments, way_points: wayPoints },
		}],
	}
}

const rad = Math.PI / 180
export function meters([a, b], [c, d]) {
	const x = (c - a) * rad * Math.cos(((b + d) / 2) * rad)
	return Math.hypot(x, (d - b) * rad) * 6371000
}

async function readJson(req) {
	let s = ''
	for await (const chunk of req) s += chunk
	return JSON.parse(s)
}
const send = (res, code, body) => {
	res.writeHead(code, { 'content-type': 'application/json' })
	res.end(JSON.stringify(body))
}

export function startShim() {
	createServer(async (req, res) => {
		try {
			const foot = req.url.includes('foot')
			if (req.url.includes('/v2/directions/')) {
				const { coordinates, options } = await readJson(req)
				return send(res, 200, toOrs(await avoidingRoute(coordinates, foot ? 'pedestrian' : 'car', options?.avoid_polygons)))
			}
			if (req.url.includes('/v2/matrix/')) {
				// Approché : distance à vol d'oiseau x 1,35. Sert seulement à ordonner une Tournée.
				const { locations, sources, destinations } = await readJson(req)
				const d = sources.map((s) => destinations.map((t) => meters(locations[s], locations[t]) * 1.35))
				return send(res, 200, { distances: d, durations: d.map((r) => r.map((m) => m / (foot ? 1.4 : 11))) })
			}
			if (req.url.includes('/v2/isochrones/')) {
				const { locations: [point], range: [seconds] } = await readJson(req)
				const p = new URLSearchParams({ resource: 'bdtopo-valhalla', point: point.join(','), costType: 'time', costValue: seconds, timeUnit: 'second', profile: foot ? 'pedestrian' : 'car', direction: 'departure' })
				const { geometry } = await ign(`https://data.geopf.fr/navigation/isochrone?${p}`)
				return send(res, 200, { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { value: seconds }, geometry }] })
			}
			send(res, 404, {})
		} catch (error) {
			console.error('ors', error.message)
			send(res, 502, {})
		}
	}).listen(8082)

	createServer(async (req, res) => {
		try {
			const url = new URL(req.url, 'http://x')
			if (url.pathname === '/reverse') return send(res, 200, { type: 'FeatureCollection', features: [] })
			const p = new URLSearchParams({ q: url.searchParams.get('q'), limit: url.searchParams.get('limit') ?? '8', index: 'poi,address' })
			for (const k of ['lat', 'lon']) if (url.searchParams.get(k)) p.set(k, url.searchParams.get(k))
			const body = await ign(`https://data.geopf.fr/geocodage/search?${p}`)
			send(res, 200, {
				type: 'FeatureCollection',
				features: body.features.map((f) => {
					const q = f.properties
					const first = (v) => (Array.isArray(v) ? v[0] : v)
					return { type: 'Feature', geometry: f.geometry, properties: { name: first(q.toponym ?? q.name ?? q.label), city: first(q.city), country: 'France', osm_value: first(q.category) } }
				}),
			})
		} catch (error) {
			console.error('photon', error.message)
			send(res, 502, {})
		}
	}).listen(2322)
	console.log('cale IGN : ors :8082, photon :2322')
}
if (process.argv[1] === fileURLToPath(import.meta.url)) startShim()
