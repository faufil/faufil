// Prises de détail qui demandent un compte, un Moyen ou un réglage particulier. Ajoutées à celles de details-terrain.mjs.
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, writeFileSync } from 'node:fs'
import { film } from './lib-video.mjs'
import { camera, P, LANGUE, NINA, PASS, UDID, as, carte, cmd, connecter, drag, e, exists, find, js, maison, mod, montrer, moyen, op, plus, q, relancer, shot, simctl, sleep, solo, sql, t, tap, type } from './details-terrain.mjs'
import { REPO } from '../android/outils.mjs'
const EN = LANGUE === 'en', hors = [220, 640]
/** iOS propose d'enregistrer le mot de passe : on refuse. */
const pasDeTrousseau = async () => { const f = await cmd({ op: 'find', timeout: 4, app: 'com.apple.springboard', label: EN ? 'Not Now' : 'Plus tard' }); if (f.ok) { await tap([f.x + f.w / 2, f.y + f.h / 2], 1.2) } else { await tap([153, 598], 1) } }
const entrer = async (m) => { await connecter(m); await tap(hors, 0.8); await tap(t('auth.submit'), 2.5); await pasDeTrousseau(); await sleep(3) }
/** Lucie : membre de l'opération, sans Moyen. Le libre-service des Moyens est ouvert. */
P.comptes = async () => {
	if (!sql(`select 1 from users where email = 'lucie@example.org'`)) execFileSync('pnpm', ['--filter', '@faufil/api', 'provision:e2e-user', '--email', 'lucie@example.org', '--password', PASS, '--name', 'Lucie Ferrand'], { cwd: REPO, stdio: 'ignore' })
	sql(`insert into auth_members (id, organization_id, user_id, role, created_at, organization_role, membership_status) select ${q(randomUUID())}, o.better_auth_organization_id, u.id, 'member', now(), 'MEMBER', 'ACTIVE' from organizations o, users u, operations p where p.id = ${q(op)} and o.id = p.owning_organization_id and u.email = 'lucie@example.org' and not exists (select 1 from auth_members m where m.organization_id = o.better_auth_organization_id and m.user_id = u.id);
	insert into operation_members (id, operation_id, user_id, organization_id, role) select gen_random_uuid(), p.id, u.id, p.owning_organization_id, 'MEMBER' from operations p, users u where p.id = ${q(op)} and u.email = 'lucie@example.org' and not exists (select 1 from operation_members m where m.operation_id = p.id and m.user_id = u.id);
	-- Sans libellé choisi, un statut s'affiche dans la langue de la prise.
	update asset_status_definitions set label = null where operation_id = ${q(op)};`)
	await (await as('claire')).post('operation.update', { id: op, selfServiceAssetChangeEnabled: true })
}
P['connexion'] = async () => { await connecter(); await tap(hors, 1); await sleep(1.5); await shot('connexion') }
P['code-de-verification'] = async () => {
	const off = () => sql(`update users set two_factor_enabled = false where id = ${NINA}; delete from two_factors where id = 'tournage';`)
	sql(`insert into two_factors (id, secret, backup_codes, user_id) values ('tournage', 'x', 'x', ${NINA}) on conflict do nothing; update users set two_factor_enabled = true where id = ${NINA};`)
	try { await tap(t('auth.submit'), 3); await pasDeTrousseau(); await tap({ ph: t('auth.twoFactorChallengeCode') }, 1.5); await sleep(1); await shot('code-de-verification') } finally { off() }
}
P['changer-de-serveur'] = async () => {
	// Version publiée : le serveur local de développement n'est pas dans la liste.
	await js(`(()=>{const m=${mod('src/lib/server-profile.ts')};if(!m.__pub){const u=m.useServerProfile;m.useServerProfile=()=>{const r=u();return {...r,availableProfiles:r.availableProfiles.filter((p)=>p.id!=='local')}};m.__pub=1}return 1})()`)
	await tap(t('auth.serverUseOther'), 1.5); await tap(t('auth.serverCustomLabel'), 1.2); await tap([220, 814], 1.8); await type(EN ? 'faufil.example.org' : 'faufil.exemple.org'); await sleep(1); await shot('changer-de-serveur')
}
P.lucie = () => entrer('lucie@example.org')
P.olivier = () => entrer('olivier@example.org')
P.nina = async () => { maison(); await entrer('nina@example.org') }
P['choisir-un-moyen'] = async () => { await tap('#choose-asset', 2.5); await shot('choisir-un-moyen') }
P['creer-mon-moyen'] = async () => {
	await montrer(t('field.createAsset.open'), 940); await tap(t('field.createAsset.open'), 1.5); await shot('creer-mon-moyen')
}
P['changer-de-moyen'] = async () => { await tap(t('field.tabs.me'), 2); await montrer(t('field.changeAsset.openButton')); await tap(t('field.changeAsset.openButton'), 2.5); await tap({ contains: 'Binôme Laval' }, 1.5); await shot('changer-de-moyen'); await tap(t('field.changeAsset.cancel'), 0.8); await tap([220, 110], 1) }
P['changer-de-statut'] = async () => { await tap(t('field.tabs.me'), 2); await tap(t('field.asset.status.change'), 1.8); await shot('changer-de-statut'); await tap([220, 110], 1) }
P.pause = async () => {
	await tap(t('field.tabs.me'), 1.5); await tap(t('field.asset.status.change'), 1.5); await tap({ contains: EN ? 'Unavailable' : 'Indisponible' }, 2); await find(t('field.asset.status.resume'), 10); await sleep(3.5); await shot('pause')
	await tap(t('field.asset.status.resume'), 2)
}
P['dernier-envoi'] = async () => { await plus(); await tap({ contains: t('field.asset.tracking') }, 2); await shot('dernier-envoi'); await tap([220, 110], 1) }
P.fond = async () => { await carte(); await tap('#map-settings-trigger', 1.2); await tap('#map-display-basemap-ign-plan', 1); await tap('#map-display-close', 1); await camera(5.4304, 44.744, 12.4); await sleep(3) }
/** Personne d'autre ne manque son Check-in pendant les prises. */
P.calme = async () => sql(`update solo_outings set planned_end_at = now() + interval '95 minutes', next_check_in_due_at = now() + interval '25 minutes' where operation_id = ${q(op)} and ended_at is null and asset_id <> ${q(e.asset.caux)};`)
P['onglet-alertes'] = async () => {
	for (let n = 0; n < 45 && !+sql(`select count(*) from alerts where operation_id = ${q(op)} and closed_at is null;`); n++) await sleep(2)
	await tap({ contains: t('field.tabs.alerts') }, 1.5); await tap({ contains: 'col des Caux' }, 3); await shot('onglet-alertes')
}
const SB = 'com.apple.springboard'
/** À lancer connecté, sur l'écran « Partage de position » d'un compte qui vient de prendre son Moyen. */
P['autoriser-la-position-iphone'] = async () => {
	const { lat, lon } = e.final.die; simctl('location', UDID, 'set', `${lat},${lon}`)
	simctl('privacy', UDID, 'reset', 'location', 'com.navisfield.debug'); await sleep(1); await relancer()
	await tap(t('field.locationDisclosure.continue'), 4); await shot('autoriser-la-position-iphone')
	console.log((await cmd({ op: 'tree', app: SB })).tree.split('\n').filter((l) => /Button|Alert/.test(l)).map((l) => l.trim().slice(0, 140)).join('\n'))
}
/** Accepte les demandes d'iOS encore à l'écran (position, notifications). */
P.accepter = async () => { for (let n = 0; n < 4; n++) { let vu = false; for (const l of EN ? ['Allow While Using App', 'Change to Always Allow', 'Allow'] : ['Autoriser lorsque l’app est active', 'Toujours autoriser', 'Autoriser']) { const f = await cmd({ op: 'find', timeout: 1, app: SB, label: l }); if (f.ok) { await tap([f.x + f.w / 2, f.y + f.h / 2], 2); vu = true; break } } if (!vu) break } }
P.position = async () => { simctl('privacy', UDID, 'grant', 'location-always', 'com.navisfield.debug'); await sleep(1); await relancer(); if (await exists(t('field.locationDisclosure.continue'))) await tap(t('field.locationDisclosure.continue'), 3); await P.accepter() }
const centre = async () => { const f = await find('#map-libre-map', 8); return [f.x + f.w / 2, f.y + f.h / 2] }
const FUMEE = [5.4450, 44.7185]
P['fiche-poi'] = async () => { solo(24); await carte(); await camera(...FUMEE, 14.2); await sleep(3); await tap(await centre(), 2.5); await shot('fiche-poi'); await tap('#map-sheet-close', 1) }
P['tous-les-types'] = async () => { await carte(); await camera(5.4335, 44.7395, 14.2); await sleep(2); await tap('#map-add-poi', 1.5); await tap('#add-poi-all-types', 2); await shot('tous-les-types'); await tap('#add-poi-close', 1) }
P['terminer-la-sortie'] = async () => { solo(18); await sleep(16); await carte(); await camera(5.4305, 44.7418, 13.8); await sleep(2.5); await tap('#solo-options', 1.8); await shot('terminer-la-sortie'); await tap(t('field.soloOuting.close'), 1) }
P['photo-de-profil'] = async () => { await plus(); await tap([180, 232], 1.8); await tap(t('field.profile.photo.choose'), 4); await tap([73, 388], 3); await shot('photo-de-profil'); await tap([220, 110], 1) }
/** Écrit dans le champ des Messages, brouillon effacé d'abord. */
async function ecrire(texte) { await tap({ ph: t('field.messages.composer.asset') }, 2, { dx: 0.96 }); await type('\u0008'.repeat(90)); await sleep(0.4); await type(texte); await sleep(0.8) }
/** Les messages de Nina écrits pendant les prises sont retirés. */
P['sans-essais'] = async () => sql(`delete from messages where operation_id = ${q(op)} and created_at > now() - interval '25 minutes' and target_asset_id = ${q(moyen)};`)
P['envoyer-une-photo'] = async () => {
	const texte = EN ? 'The smoke seen from here.' : 'La fumée vue d’ici.'
	await tap({ contains: t('field.tabs.messages') }, 2)
	await ecrire(texte); await tap([30, 330], 1.5)
	await tap('#composer-attach', 1.5); await tap('#attach-photos', 4); await tap([220, 422], 1.5); await tap([398, 148], 3.5); await shot('envoyer-une-photo')
}
/** Le serveur s'arrête le temps de la prise, puis repart : COUPER et REMETTRE sont des commandes du poste. */
const api = (n) => execFileSync('sh', ['-c', process.env[n]], { stdio: 'ignore' })
P['message-en-attente'] = async () => {
	await relancer(); await tap({ contains: t('field.tabs.messages') }, 2.5); api('COUPER')
	try {
		await ecrire(EN ? 'Fallen tree on the trail, I am going around it.' : 'Arbre tombé sur le sentier, je le contourne.'); await tap(t('field.messages.send'), 1); await tap([30, 330], 1)
		await find({ contains: t('field.messages.status.pending') }, 25); await sleep(1); await shot('message-en-attente')
		await carte(); await camera(5.4305, 44.7418, 13.8); await find('#liaison-banner', 60).catch(() => find({ contains: t('field.liaison.lostTitle') }, 40)); await sleep(2.5); await shot('liaison-perdue')
	} finally { api('REMETTRE'); await sleep(6); await P['sans-essais']() }
}
const sansTrajet = async () => { const d = await (await as('nina')).get('poiAssignment.myCurrent', { operationId: op }); if (d) await (await as('bastien')).post('poiAssignment.unassign', { id: d.id }); return d }
P['annuler-le-trajet'] = async () => {
	maison(); await sansTrajet(); await (await as('bastien')).post('poiAssignment.assign', { assetId: moyen, poiId: e.poi.eauSallieres }); await carte()
	await find('#destination-card-navigate', 25); await sleep(2); await tap('#destination-card', 2.5, { dx: 0.35 }); await shot('_destination')
	await tap(t('field.destination.unassign'), 2); await shot('annuler-le-trajet'); await tap(t('field.destination.unassignConfirmCancel'), 1)
}
P.arrivee = async () => {
	const { fin } = await import('./trajet.mjs'), route = await fin('eauSallieres', 160), [lon, lat] = route[0], n = await as('nina')
	await sansTrajet(); simctl('location', UDID, 'set', `${lat},${lon}`); await carte(); await camera(...route.at(-1), 15.6)
	console.log(await js("(()=>{const m=[...__r.getModules()].find(([i,x])=>/react-native-background-geolocation\\/src\\/index\\.[jt]s$/.test(x.verboseName||''));if(!m)return 'introuvable';const d=__r(m[0]);(d.default||d).changePace(true);return 'en mouvement'})()"))
	await (await as('bastien')).post('poiAssignment.assign', { assetId: moyen, poiId: e.poi.eauSallieres }); await find('#destination-card-navigate', 25); await sleep(2)
	simctl('location', UDID, 'start', '--speed=10', '--interval=1', ...route.map(([x, y]) => `${y},${x}`))
	for (let i = 0; i < 80; i++) { const d = await n.get('poiAssignment.myCurrent', { operationId: op }); if (!d || d.arrivedAt) break; await sleep(0.4) }
	await sleep(1.2); await shot('arrivee'); await sleep(4); await shot('_arrivee-2'); maison()
}
/** Attend une notification d'iOS. */
const vue = async (texte, s = 90) => { for (const fin = Date.now() + s * 1000; Date.now() < fin;) { const f = await cmd({ op: 'find', timeout: 1, app: SB, contains: texte }); if (f.ok) return f; await sleep(0.3) } return { ok: false } }
/** Première page de l'écran d'accueil. */
const accueil = async () => { execFileSync('xcrun', ['simctl', 'launch', UDID, SB], { stdio: 'ignore' }); await sleep(2); await drag([70, 600], [390, 600], 1200, 0); await sleep(1.5) }
/** L'alarme de l'app se déclenche après le délai de réponse. « Tout va bien » remet la scène en ordre. */
P['alarme-de-check-in'] = async () => {
	// iOS programme les alarmes à l'heure du Mac : l'app la prend aussi, sinon il les croit passées.
	maison(); await sansTrajet(); solo(24); await relancer('Europe/Paris'); await carte(); solo(-4.2); await find(t('field.soloOuting.allGoodQuestion'), 20); await sleep(2); await accueil()
	const f = await vue(t('field.soloOuting.alarmTitle')); await sleep(1); await shot('alarme-de-check-in'); console.log(f.ok ? 'notification vue' : 'sans notification')
	await relancer(); await tap(t('field.soloOuting.allGood'), 3); solo(24)
}
P['notification-urgente'] = async () => {
	await carte(); await accueil()
	await (await as('claire')).post('message.send', { operationId: op, targetType: 'asset', targetAssetId: moyen, text: 'Le feu passe la crête côté sud. Redescends au refuge maintenant.', urgent: true })
	const f = await vue('Redescends au refuge'); await sleep(0.8); await shot('notification-urgente'); console.log(f.ok ? 'notification vue' : 'sans notification')
	await P['sans-essais']()
}
/** Cache de cartes vidé et réseau du simulateur intact : le téléchargement dure assez pour la prise. */
P['plan-ign-hors-ligne'] = async () => {
	maison(); await carte(); await camera(5.4304, 44.744, 12.4); await sleep(2)
	await tap('#map-settings-trigger', 1.5); await shot('_reglages'); console.log((await cmd({ op: 'tree' })).tree.split('\n').filter((l) => /offline-map/.test(l)).map((l) => l.trim().slice(0, 200)).join('\n'))
	const f = await cmd({ op: 'find', timeout: 2, id: 'offline-map-download' }); if (f.ok) { await tap('#offline-map-download', 1.2); await shot('plan-ign-hors-ligne'); await find('#offline-map-ready', 90); await sleep(1); await shot('_prete') }
	await tap('#map-display-close', 1)
}
/** Lucie redevient extérieure à l'opération, sans Moyen. */
P['lucie-dehors'] = async () => sql(`delete from asset_position_history where asset_id in (select id from assets where operation_id = ${q(op)} and name = 'Lucie Ferrand'); delete from assets where operation_id = ${q(op)} and name = 'Lucie Ferrand'; delete from operation_members where operation_id = ${q(op)} and user_id = (select id from users where email = 'lucie@example.org');`)
const lien = async () => (await (await as('bastien')).post('operationJoinLink.create', { operationId: op, role: 'MEMBER', organizationId: sql(`select organization_id from operation_organizations where operation_id = ${q(op)} limit 1;`).trim() })).id
/** Un simulateur n'a pas de caméra : le lien contenu dans le QR code est ouvert, et le film commence dans l'app. */
P['rejoindre-par-qr-code'] = async () => {
	await P['lucie-dehors'](); simctl('location', UDID, 'set', '44.7436,5.4262'); await js(`${mod('src/lib/map-preferences.ts')}.persistMapStyleId('ign-plan')`); await relancer(); await sleep(2); await accueil()
	simctl('openurl', UDID, `faufil://join?id=${await lien()}`); await sleep(2.5); await tap([294, 515], 3); await find(t('field.joinOperation.confirm'), 15)
	await film(`rejoindre-par-qr-code-${LANGUE}`, async (dit) => {
		await sleep(4); await tap(t('field.joinOperation.confirm'), 0.5); dit('rejoindre'); await find(t('field.joinOperation.continue'), 10); await sleep(1.8); await tap(t('field.joinOperation.continue'), 0.5); dit('continuer')
		if (await exists(t('field.locationDisclosure.continue'), 4)) { await sleep(2.5); await tap(t('field.locationDisclosure.continue'), 0.5); dit('position') }
		await find('#map-libre-map', 15); dit('carte'); await sleep(6)
	})
	await shot('_carte')
}
/** Nina est « Disponible » : une prise précédente a pu la laisser « Actif ». */
P.disponible = async () => sql(`update assets set status_id = (select id from asset_status_definitions where operation_id = ${q(op)} and code = 'available') where id = ${q(moyen)};`)
