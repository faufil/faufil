// Une image par fonction de l'App Terrain, sur le simulateur iPhone. Lancer par details.mjs.
process.env.APPAREIL ??= 'iphone'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const o = await import('../android/outils.mjs'), i = await import('./lib-video.mjs')
export const { etat, mod, q, sleep, sql, as, PASS } = o, { cmd, exists, find, gps, simctl, type, UDID, press, drag } = i
export const LANGUE = process.env.LANGUE ?? 'fr', APP = 'com.navisfield.debug', TZ = process.env.FUSEAU ?? 'Europe/Paris'
const SORTIE = join(o.REPO, 'sortie-captures/doc-details', LANGUE), textes = JSON.parse(readFileSync(join(o.REPO, `packages/i18n/src/locales/${LANGUE}.json`)))
/** Le texte affiché par l'app, d'après sa clé de traduction. */
export const t = (cle, v = {}) => { const s = cle.split('.').reduce((x, k) => x?.[k], textes); if (typeof s !== 'string') throw new Error(`clé absente : ${cle}`); return s.replace(/\{\{(\w+)\}\}/g, (_, k) => v[k]) }
const tenace = (f) => async (...a) => { for (let n = 0; ; n++) try { return await f(...a) } catch (err) { if (n > 5) throw err; await sleep(1) } }
export const js = tenace(o.js), camera = tenace(o.camera)
export const e = etat(), op = e.op, moyen = e.asset.valcroissant, NINA = q(e.users.nina)
export const tap = async (s, after = 0.6, opt = {}) => { const f = await i.tap(s, { gap: 0, timeout: 12, ...opt }); await sleep(after); return f }
export const maison = () => gps(e.final.valcroissant.lat, e.final.valcroissant.lon)
export const heure = () => simctl('status_bar', UDID, 'override', '--time', new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: TZ }), '--batteryState', 'discharging', '--batteryLevel', '100', '--wifiBars', '3', '--cellularBars', '4', '--operatorName', '', '--dataNetwork', 'wifi')
export async function shot(nom) { heure(); await sleep(0.5); mkdirSync(SORTIE, { recursive: true }); simctl('io', UDID, 'screenshot', '--type=png', join(SORTIE, `${nom}.png`)); console.log('image', LANGUE, nom) }
/** Relance l'app sans LogBox. L'écran de connexion est celui de la version publiée : pas de pastille « serveur » de développement. */
export async function relancer(fuseau = TZ) {
	try { simctl('terminate', UDID, APP) } catch {}
	execFileSync('xcrun', ['simctl', 'launch', UDID, APP], { env: { ...process.env, SIMCTL_CHILD_TZ: fuseau }, stdio: 'ignore' })
	for (let n = 0; n < 40; n++) { await sleep(0.7); try { if (await o.js(`(()=>{const d=${mod('LogBox/Data/LogBoxData.js')};d.setDisabled(true);d.clear();${mod('src/lib/server-profile.ts')}.shouldShowServerPicker=()=>false;return d.isDisabled()})()`)) return await sleep(3) } catch {} }
	throw new Error("l'app ne démarre pas")
}
export const plus = async () => { await tap(t('field.tabs.more'), 1.2) }
export const carte = async () => { await tap(t('field.tabs.map'), 0.8) }
/** Fait défiler jusqu'à voir l'élément au-dessus de la barre d'onglets. */
export async function montrer(s, bas = 830) { for (let n = 0; n < 8; n++) { const f = await cmd({ op: 'find', timeout: 0, ...(typeof s === 'string' ? (s.startsWith('#') ? { id: s.slice(1) } : { label: s }) : s) }); if (f.ok && f.y > 60 && f.y + f.h < bas) return f; await drag([220, 700], [220, 400], 500, 0); await sleep(0.6) } throw new Error(`hors de vue : ${JSON.stringify(s)}`) }
const fermer = async () => { await tap([220, 140], 1.2) }
export const solo = (min) => sql(`update solo_outings set no_network_until = null, next_check_in_due_at = now() + interval '${min} minutes' where operation_id = ${q(op)} and asset_id = ${q(moyen)} and ended_at is null;`)
export async function deconnecter() { await plus(); await montrer(t('field.profile.signOut')); await tap(t('field.profile.signOut'), 1.2); await tap([220, 840], 4) }
export async function connecter(email = 'nina@example.org') { await tap({ ph: t('auth.email') }, 1.5); await type(email); await tap({ ph: t('auth.password') }, 1); await type(PASS); await sleep(0.5) }

export const P = {}
P.relancer = async () => { maison(); await relancer() }
P.langue = async () => { await js(`${mod('src/lib/language.ts')}.persistLanguage('${LANGUE}')`); await js(`${mod('src/lib/theme-preference.ts')}.persistThemePreference('light')`); await sleep(0.5); await relancer() }
P.theme = async () => { await plus(); await montrer('#theme-choice-dark'); await sleep(1.6); await shot('theme') }
P.diagnostic = async () => { await plus(); await montrer('#profile-diagnostics-row'); await tap('#profile-diagnostics-row', 2.5); await shot('diagnostic'); await fermer() }
P['envoyer-un-retour'] = async () => {
	await plus(); await montrer(t('field.profile.feedbackRowTitle')); await tap(t('field.profile.feedbackRowTitle'), 1.5)
	await tap([220, 740], 1.8); await type(LANGUE === 'en' ? 'The Laval water tank is missing from search.' : 'La citerne de Laval ne sort pas dans la recherche.'); await sleep(1); await shot('envoyer-un-retour')
}
P['telecharger-mes-donnees'] = async () => { await plus(); await montrer(t('field.profile.accountAndDataRowTitle')); await tap(t('field.profile.accountAndDataRowTitle'), 1.5); await shot('telecharger-mes-donnees'); await fermer() }
P.moi = async () => { await tap(t('field.tabs.me'), 2) }
P.plus = plus
P.deconnecter = deconnecter
P.connexion = async () => { await connecter(); await shot('connexion') }
P.entrer = async () => { if (await exists(t('auth.submit'))) await tap(t('auth.submit'), 5) }
P.arbre = async () => console.log((await i.tree()).split('\n').filter((l) => /identifier|label/.test(l)).map((l) => l.trim().slice(0, 190)).join('\n'))
P.essai = async () => shot('_essai')
