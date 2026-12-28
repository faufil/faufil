// Carte prête à filmer. Le fond Plan IGN ne déclare pas de polices : ouvert directement, il perd les points et zones nommés.
// On relance donc l'app sur « Rues », on charge la zone large, puis on passe sur Plan IGN. Option : --rues pour y rester.
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { clock, cmd, exists, sleep, tap } from './lib-video.mjs'
clock()
const fond = async (nom) => { await tap('#map-settings-trigger', { gap: 0.4 }); await tap(nom, { gap: 0.6 }); await tap('#map-settings-trigger', { gap: 0.6 }) }
if (await exists('Carte')) await tap('Carte', { gap: 0 })
await fond('Rues'); await sleep(0.6)
execFileSync(join(import.meta.dirname, 'lancer-app.sh')); await sleep(3.5)
await cmd({ op: 'pinch', id: 'map-libre-map', scale: Number(process.env.PINCH ?? 0.2), v: -1.5 }); await sleep(4)
if (!process.argv.includes('--rues')) await fond('Plan IGN (France)')
await sleep(2)
