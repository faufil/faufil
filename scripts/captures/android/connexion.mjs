// Relie l'app à l'API locale et connecte Nina (compte fictif de la scène).
import { exists, find, js, mod, PASS, relancer, sh, sleep, tap, type } from './outils.mjs'
await relancer()
await js(`${mod('src/lib/server-profile.ts')}.persistSelection({profileId:'local',offgridAddress:'',localAddress:'http://localhost:3012',customAddress:'',customWebOrigin:'',customMapStyleUrl:''})`)
await sleep(0.5); await relancer(); await find('Email', 20)
await tap('Email'); type('nina@example.org'); sh('input keyevent 61'); await sleep(0.3)
type(PASS); sh('input keyevent 111'); await sleep(0.5); if (await exists('Se connecter')) await tap('Se connecter', 4)
