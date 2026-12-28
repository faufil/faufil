import { execFileSync } from 'node:child_process'
export const API = process.env.API_URL ?? 'http://localhost:3002'
export const WEB = process.env.WEB_URL ?? 'http://localhost:5173'
export const REPO = process.env.REPO ?? '/home/user/navis-last'
const PG = process.env.PG_CONTAINER ?? 'navis-last-postgres-1'

export const sql = (text) =>
	execFileSync('docker', ['exec', '-i', PG, 'psql', '-U', 'navis', '-d', process.env.PG_DB ?? 'navis', '-v', 'ON_ERROR_STOP=1', '-qAt'], { input: text, encoding: 'utf8', maxBuffer: 1e8 }).trim()
export const q = (v) => (v == null ? 'null' : `'${String(v).replaceAll("'", "''")}'`)

export async function login(email, password) {
	const res = await fetch(`${API}/api/auth/sign-in/email`, {
		method: 'POST', headers: { 'content-type': 'application/json', origin: WEB }, body: JSON.stringify({ email, password }),
	})
	if (!res.ok) throw new Error(`connexion ${email} : ${res.status} ${await res.text()}`)
	const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ')
	const call = async (method, path, input) => {
		const url = `${API}/trpc/${path}`
		const r = method === 'GET'
			? await fetch(`${url}?input=${encodeURIComponent(JSON.stringify(input ?? {}))}`, { headers: { cookie } })
			: await fetch(url, { method, headers: { cookie, origin: WEB, 'content-type': 'application/json' }, body: JSON.stringify(input ?? {}) })
		const body = await r.json()
		if (body.error) throw new Error(`${path} : ${body.error.message}`)
		return body.result.data
	}
	return { get: (p, i) => call('GET', p, i), post: (p, i) => call('POST', p, i) }
}

const rad = Math.PI / 180
export function meters([a, b], [c, d]) {
	return Math.hypot((c - a) * rad * Math.cos(((b + d) / 2) * rad), (d - b) * rad) * 6371000
}
export function bearing([a, b], [c, d]) {
	return ((Math.atan2((c - a) * Math.cos(b * rad), d - b) / rad) + 360) % 360
}
/** Point à la fraction t d'une ligne, avec le cap. */
export function along(line, t) {
	const lens = line.slice(1).map((p, i) => meters(line[i], p))
	let left = lens.reduce((x, y) => x + y, 0) * Math.min(1, Math.max(0, t))
	for (let i = 0; i < lens.length; i++) {
		if (left <= lens[i] && lens[i] > 0) {
			const f = left / lens[i]
			const [a, b] = [line[i], line[i + 1]]
			return { lon: a[0] + (b[0] - a[0]) * f, lat: a[1] + (b[1] - a[1]) * f, heading: bearing(a, b) }
		}
		left -= lens[i]
	}
	const z = line.at(-1)
	return { lon: z[0], lat: z[1], heading: 0 }
}
