// LANGUE=fr node details.mjs relancer theme diagnostic … : une prise de détail par nom.
import { P, shot } from './details-terrain.mjs'
import './details-terrain-scene.mjs'
for (const n of process.argv.slice(2)) { try { await P[n]() } catch (err) { console.log(n, 'RATÉ', err.message); process.exitCode = 1; try { await shot(`_rate-${n}`) } catch {} } }
process.exit()
