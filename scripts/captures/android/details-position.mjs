// Demande de position d'Android : LANGUE=fr|en node details-position.mjs. L'émulateur est déjà dans cette langue.
// L'app repart de zéro (données de l'émulateur seulement) ; elle lit Metro sur le port 8097.
import { join } from 'node:path'
const LANGUE = process.env.LANGUE ?? 'fr', EN = LANGUE === 'en'; process.env.SORTIE = join(process.env.REPO, 'sortie-captures/doc-details', LANGUE)
const { APP, PASS, find, js, mod, relancer, sh, shot, sleep, tap, type } = await import('./outils.mjs')
sh(`pm clear ${APP}; run-as ${APP} mkdir -p shared_prefs; echo '<map><string name="debug_http_host">localhost:8097</string></map>' | run-as ${APP} sh -c 'cat > shared_prefs/${APP}_preferences.xml'`)
// Une Sortie en solo en cours fait demander les notifications avant tout le reste : accordées d'avance.
sh(`pm grant ${APP} android.permission.POST_NOTIFICATIONS`)
await relancer()
await js(`${mod('src/lib/server-profile.ts')}.persistSelection({profileId:'local',offgridAddress:'',localAddress:'http://localhost:3012',customAddress:'',customWebOrigin:'',customMapStyleUrl:''})`)
await js(`${mod('src/lib/language.ts')}.persistLanguage('${LANGUE}')`); await js(`${mod('src/lib/theme-preference.ts')}.persistThemePreference('light')`); await sleep(1); await relancer()
await tap('Email'); type('nina@example.org'); sh('input keyevent 61'); await sleep(0.3); type(PASS); sh('input keyevent 111'); await sleep(0.8)
await tap(EN ? 'Sign in' : 'Se connecter', 5)
await tap(EN ? 'I understand, continue' : "J'ai compris, continuer", 3); shot('autoriser-la-position-android'); process.exit()
