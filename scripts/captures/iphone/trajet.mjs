// Fin d'un trajet à pied vers un point de la scène, un relevé tous les « pas » mètres.
import { join } from 'node:path'
import { REPO, along, etat, meters } from './lib-video.mjs'
const { POIS } = await import(join(REPO, 'scripts/captures/scenes/massif.mjs'))
const { ignRoute } = await import(join(REPO, 'scripts/captures/ors-ign.mjs'))
export async function fin(cle, mètres, pas = 10) {
	const p = etat.final.valcroissant
	const g = (await ignRoute([[p.lon, p.lat], POIS[cle].slice(2)], 'pedestrian')).portions.flatMap((x) => x.steps.flatMap((s) => s.geometry.coordinates))
	const total = g.slice(1).reduce((d, c, i) => d + meters(g[i], c), 0), out = []
	for (let d = Math.max(0, total - mètres); d <= total; d += pas) { const c = along(g, d / total); out.push([c.lon, c.lat]) }
	return out
}
