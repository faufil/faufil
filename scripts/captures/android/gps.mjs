// Garde la position de l'émulateur fraîche, une fois par seconde. Trajet : écrire {"route":[[lon,lat],…]} dans $GPS_FILE.
import { existsSync, readFileSync } from 'node:fs'
import { etat, gps } from './outils.mjs'
let i = 0, last = ''
setInterval(() => {
	const f = process.env.GPS_FILE, brut = f && existsSync(f) ? readFileSync(f, 'utf8') : ''
	if (brut !== last) { last = brut; i = 0 }
	const { lon, lat } = etat().final.valcroissant
	const route = brut ? JSON.parse(brut).route : [[lon, lat]]
	const [x, y] = route[Math.min(i++, route.length - 1)]
	try { gps(y + (i % 2) * 1e-6, x) } catch {}
}, 1000)
