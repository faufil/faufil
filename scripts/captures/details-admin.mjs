// Priorité 3 des prises de détail : connexion, Organisation, profil, administration d'instance.
// Appelé par `capture-details.mjs`, qui fournit les repères d'écran.
import { DOMAIN, PASSWORD } from './scene.mjs'
import { WEB, q, sql } from './lib.mjs'
import { etat, opUrl, t } from './pw.mjs'

const ORG = etat.org.apmd ?? Object.values(etat.org)[0], organisation = `${WEB}/organizations/${ORG}`
const CLAIRE = q(etat.users.claire)
const FULL = { x: 0, y: 0, width: 1440, height: 900 }
const EXTRA = ['Exercice de printemps, Justin', 'Veille de Pâques, Glandasse', 'Veille du 15 août, Archiane']
const sansOperations = () => sql(`delete from operations where owning_organization_id = ${q(ORG)} and name in (${EXTRA.map(q)});`)
const gestionnaire = () => sql(`insert into instance_managers (user_id) values (${CLAIRE}) on conflict do nothing;`)
const simpleCompte = () => sql(`delete from instance_managers where user_id = ${CLAIRE};`)

/** Remplit l'écran de connexion d'un compte de la scène, sans session ouverte. */
async function seConnecter(p, who) {
	await p.context().clearCookies()
	await p.goto(`${WEB}/login`)
	await p.getByLabel(t('auth.email')).fill(`${who}@${DOMAIN}`)
	await p.locator('input[type=password]').fill(PASSWORD)
}
/** Une petite montagne dessinée, comme photo de profil d'une personne qui n'existe pas. */
async function portrait(p) {
	const page = await p.context().newPage()
	await page.setViewportSize({ width: 400, height: 400 })
	await page.setContent('<body style="margin:0"><svg width="400" height="400" viewBox="0 0 400 400"><rect width="400" height="400" fill="#f3d9a4"/><circle cx="285" cy="120" r="46" fill="#e9973f"/><path d="M0 330 130 130 215 250 270 180 400 340V400H0Z" fill="#5c7f67"/><path d="M130 130 98 180l24-8 14 16 20-14 9 5Z" fill="#fff"/><path d="M0 360 160 290 400 370V400H0Z" fill="#2f5140"/></svg>')
	const image = await page.screenshot()
	await page.close()
	return image
}

const LOGO = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" fill="#28527a"/><circle cx="35" cy="13" r="5" fill="#f2b632"/><path d="M0 40 17 16l10 14 6-8 15 18v8H0z" fill="#8fb8de"/><path d="M0 40q24-10 48 0v8H0z" fill="#4c8a3f"/></svg>')}`

export const admin = ({ button }) => ({
	connexion: { act: async (p) => { await seConnecter(p, 'claire') }, clip: { x: 440, y: 0, width: 560, height: 420 } },
	'double-authentification': { alone: true, before: () => sql(`insert into two_factors (id, secret, backup_codes, user_id) values ('tournage', 'x', 'x', ${q(etat.users.bastien)}) on conflict do nothing; update users set two_factor_enabled = true where id = ${q(etat.users.bastien)};`), act: async (p) => {
		await seConnecter(p, 'bastien'); await p.getByRole('button', { name: t('auth.submit'), exact: true }).click(); await p.getByText(t('auth.twoFactorChallengeTotpHint')).waitFor()
	}, clip: { x: 440, y: 0, width: 560, height: 420 }, after: () => sql(`update users set two_factor_enabled = false where id = ${q(etat.users.bastien)}; delete from two_factors where id = 'tournage';`) },
	'liste-des-operations': { alone: true, url: () => `${organisation}/operations`, before: async (chief) => {
		sansOperations()
		for (const [name, type, status, days] of [[EXTRA[0], 'TRAINING', 'ACTIVE', 2], [EXTRA[1], 'REAL', 'PREPARING', 1], [EXTRA[2], 'REAL', 'CLOSED', 130]]) {
			const o = await chief.post('operation.create', { name, type, owningOrganizationId: ORG })
			sql(`update operations set status = '${status}', created_at = now() - interval '${days} days', activated_at = ${status === 'PREPARING' ? 'null' : `now() - interval '${days} days'`}, closed_at = ${status === 'CLOSED' ? `now() - interval '${days - 1} days'` : 'null'} where id = ${q(o.id)};`)
		}
	}, after: sansOperations, clip: { x: 0, y: 0, width: 1440, height: 470 } },
	// L'Organisation passe à l'essai, avec un logo, le temps de la prise.
	...Object.fromEntries([['essai-24h', 21 * 60 + 12, 111], ['essai-derniere-heure', 48, 163]].map(([name, minutes, height]) => [name, { alone: true, before: () => sql(`update organizations set tier = 'TRIAL', logo_url = ${q(LOGO)} where id = ${q(ORG)}; update operations set planned_end_at = now() + interval '${minutes} minutes 40 seconds' where id = ${q(etat.op)};`),
		clip: { x: 0, y: 0, width: 1440, height }, after: () => sql(`update organizations set tier = 'FREE', logo_url = null where id = ${q(ORG)}; update operations set planned_end_at = null where id = ${q(etat.op)};`) }])),
	'types-et-icones': { url: () => opUrl('parametres/types-poi'), act: async (p) => { await button(p, 'poiTypes.create').click(); const w = p.getByRole('dialog').last(); await w.getByRole('textbox').first().fill('Bergerie'); await w.getByRole('button', { name: t('iconPicker.names.MapPin'), exact: true }).click(); await p.waitForTimeout(900) }, clip: { x: 390, y: 260, width: 640, height: 640 } },
	consommation: { url: () => `${organisation}/consumption`, clip: FULL },
	profil: { alone: true, url: () => `${WEB}/profile`, act: async (p) => { await p.locator('input[type=file]').first().setInputFiles({ name: 'portrait.png', mimeType: 'image/png', buffer: await portrait(p) }); await p.waitForTimeout(2500) }, clip: FULL, after: () => sql(`update users set image = null where id = ${CLAIRE};`) },
	balises: { alone: true, url: () => `${organisation}/hardware/trackers`, before: () => { gestionnaire(); sql(`delete from organization_trackers where organization_id = ${q(ORG)};
		insert into organization_trackers (id, organization_id, kind, mode, node_id, label, last_battery_level, last_firmware_version, last_seen_at) values
		${[['!a1b2c301', 'Balise 1, Guets', 92, 0], ['!a1b2c302', 'Balise 2, Patrouilles', 78, 2], ['!a1b2c303', 'Balise 3, réserve', 100, 2900]].map(([node, label, b, m]) => `(gen_random_uuid(), ${q(ORG)}, 'meshtastic', 'private', ${q(node)}, ${q(label)}, ${b}, '2.5.20', now() - interval '${m} minutes')`)};`) },
	after: () => { simpleCompte(); sql(`delete from organization_trackers where organization_id = ${q(ORG)};`) }, clip: { x: 0, y: 0, width: 1440, height: 420 } },
	// « Créer un agent » hands over to « Brancher », which shows the key once.
	'connecter-un-agent': { alone: true, url: () => `${WEB}/instance-admin/access/agents`, before: gestionnaire, act: async (p) => {
		await button(p, 'instanceAdmin.agents.create.open').click()
		await p.locator('#agent-name').fill('Assistant de veille'); await button(p, 'instanceAdmin.agents.create.submit').click()
		await p.getByText(t('instanceAdmin.secretOnce.title')).waitFor()
		// Ni clé lisible, ni adresse du poste de tournage.
		await p.evaluate(() => {
			for (const el of document.querySelectorAll('[role=dialog] code, [role=dialog] pre')) {
				el.textContent = el.textContent.replace(/https?:\/\/[^\s"]+\/mcp/g, 'https://api.example.org/mcp').replace(/[A-Za-z0-9_]{3,}(•+|…)[A-Za-z0-9]{4}/g, (_, milieu) => (milieu === '…' ? '••••••••' : '•'.repeat(40)))
			}
		})
		await p.waitForTimeout(400)
	}, clip: { x: 370, y: 170, width: 700, height: 560 }, after: () => { sql(`delete from users where name = 'Assistant de veille';`); simpleCompte() } },
	...Object.fromEntries([['instance-vue-d-ensemble', ''], ['instance-serveur', '/server']].map(([name, path]) => [name, { alone: true, url: () => `${WEB}/instance-admin${path}`, before: () => {
		gestionnaire(); sql(`update trackers set last_seen_at = now(); update asset_positions set last_captured_at = now(); update server_metrics_samples set navis_errors_5xx_per_min = 0;`)
	}, clip: FULL, after: simpleCompte }])),
})
