// Garde les positions fraîches pendant les prises de vue : chaque Moyen redonne sa place toutes les 15 s.
import { readFileSync } from 'node:fs'
import { login } from './lib.mjs'
import { ASSETS, DOMAIN, ETAT, PASSWORD } from './scene.mjs'
const { op } = JSON.parse(readFileSync(ETAT))
const who = {}
for (const [k, a] of Object.entries(ASSETS)) if (!a.pause) who[k] = await login(`${a.crew[0]}@${DOMAIN}`, PASSWORD)
const skip = new Set((process.env.SKIP ?? '').split(',')) // Moyens tenus par un vrai téléphone
const tick = () => { const { final, tenus = [] } = JSON.parse(readFileSync(ETAT)); return Promise.all(Object.entries(who).filter(([k]) => !skip.has(k) && !tenus.includes(k)).map(([k, s]) => {
	const p = final[k]
	return s.post('position.report', { operationId: op, lat: p.lat + (Math.random() - 0.5) * 1e-5, lon: p.lon + (Math.random() - 0.5) * 1e-5, accuracy: 6, heading: p.heading, speed: p.speed, batteryLevel: ASSETS[k].battery, capturedAt: new Date().toISOString() }).catch((e) => console.error(k, e.message))
})) }
await tick(); console.log('positions en cours'); setInterval(tick, 15000)
