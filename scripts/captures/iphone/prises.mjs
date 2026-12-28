// Une prise par fonction : node prises.mjs 02 03 …
import { cmd, simctl, UDID, drag, etat, exists, film, find, gps, login, PASS, press, q, sleep, sql, tap, type } from './lib-video.mjs'
const op = etat.op, moyen = etat.asset.valcroissant
const as = (k) => login(`${k}@example.org`, PASS)
const sortie = `operation_id = ${q(op)} and asset_id = ${q(moyen)} and ended_at is null`
const P = {}
P['01'] = async () => {
	const id = sql(`select id from solo_outings where ${sortie};`)
	if (id) await (await as('nina')).post('soloOuting.end', { id })
	await tap('Carte'); await find('#solo-start', 25); await sleep(1.5)
	await film('01-partir-en-solo', async (dit) => {
		await tap('#solo-start'); dit('feuille')
		await tap('#solo-duration-240', { gap: 2 }); await tap('#solo-interval-15'); await tap('#solo-grace-10'); dit('réglé')
		await tap('#solo-start-confirm', { gap: 1.8 }); await find('#solo-check-in', 8); dit('parti'); await sleep(2.5)
	})
}
P['02'] = async () => {
	sql(`update solo_outings set no_network_until = null, next_check_in_due_at = now() + interval '26 seconds' where ${sortie};`)
	await sleep(22)
	await film('02-check-in', async (dit) => {
		await find({ label: 'Tout va bien ?' }, 12); dit('demande'); await sleep(3)
		await tap('#solo-check-in'); await find({ contains: 'Check-in à' }, 8); dit('répondu'); await sleep(3)
	})
}
P['03'] = async () => {
	await film('03-sans-reseau', async (dit) => {
		await tap('#solo-options'); await tap('#solo-no-network', { gap: 1.8 }); dit('feuille')
		await tap('#solo-absence-120', { gap: 1.6 }); await tap('#solo-absence-confirm', { gap: 1.5 })
		await find('Sans réseau annoncé', 8); dit('annoncé'); await sleep(3)
	})
}
P['04'] = async () => {
	await film('04-sos', async (dit) => {
		await press('#sos-button', 3.4); dit('SOS'); await find('#sos-lift', 12); await sleep(2.2); dit('bandeau')
		await tap('#sos-lift', { gap: 1.5 }); await tap('#sos-lift-confirm', { gap: 1.8 }); dit('levé'); await find('#sos-button', 10); await sleep(2)
	})
}
P['05'] = async () => {
	const b = await as('bastien')
	sql(`delete from messages where operation_id = ${q(op)} and target_asset_id = ${q(moyen)} and created_at > now() - interval '25 minutes';`)
	if (!(await exists('Carte'))) throw new Error('app fermée')
	if (await exists({ ph: 'Message au Coordinateur' })) await tap([30, 330])
	await sleep(0.7); await tap('Carte'); await sleep(2)
	await film('05-messages', async (dit) => {
		await b.post('message.send', { operationId: op, targetType: 'asset', targetAssetId: moyen, text: 'Nina, le binôme Laval approche de la fumée. Tu la vois d’où tu es ?', urgent: false })
		await find({ app: 'com.apple.springboard', contains: 'Bastien Oller' }, 10); dit('reçu'); await sleep(1.8)
		await tap([220, 95]); await find({ contains: 'Tu la vois' }, 8); dit('lu'); await sleep(2)
		await tap({ ph: 'Message au Coordinateur' }); await sleep(0.9); await type('Oui, elle ne grossit pas.'); await sleep(0.8)
		await tap('Envoyer'); dit('répondu'); await sleep(1.2); await tap([30, 330]); await sleep(2.5)
	})
}
P['06'] = async () => {
	const c = await as('claire')
	for (const p of await c.get('poi.list', { operationId: op })) if (/Paradis/.test(p.name)) await c.post('poi.delete', { id: p.id })
	await tap('Carte'); await sleep(1.5)
	await film('06-signaler-fumee', async (dit) => {
		await drag([250, 420], [170, 330], 260); await sleep(0.8)
		await tap('Créer un POI'); dit('types'); await tap('Fumée', { gap: 2 }); await sleep(1.2)
		await tap({ label: 'Nom', last: true }); await sleep(0.7)
		await type(' au-dessus du Paradis'); await sleep(0.8)
		await tap('Créer le point'); dit('créé'); await sleep(3.5)
	})
}
P['08'] = async () => {
	await tap('Carte'); await sleep(1.5)
	await film('08-carte-et-fonds', async (dit) => {
		await drag([320, 520], [220, 570], 240); await sleep(1); await tap([199, 402]); dit('fiche')
		await sleep(2.8); await tap([220, 230]); await sleep(0.8)
		await tap('#map-settings-trigger'); await tap('Satellite', { gap: 1.6 }); await tap('#map-settings-trigger', { gap: 1.8 }); dit('satellite'); await sleep(2.5)
		await tap('#map-settings-trigger'); await tap('Plan IGN (France)', { gap: 1.4 }); await tap('#map-settings-trigger', { gap: 1.6 }); dit('IGN'); await sleep(2)
	})
}
P['09'] = async () => {
	await tap('Moi'); await sleep(1.5)
	await film('09-equipe-et-statut', async (dit) => {
		await drag([220, 700], [220, 330], 420); await sleep(1.6); await drag([220, 330], [220, 720], 600); await sleep(0.6)
		await tap('Changer'); dit('statuts'); await tap('Indisponible', { gap: 2.2 }); dit('pause'); await find('Reprendre', 8); await sleep(2.5)
		await tap('Reprendre'); dit('reprise'); await sleep(3)
	})
}
P['07'] = async () => {
	const { execFileSync } = await import('node:child_process')
	const { fin } = await import('./trajet.mjs')
	const b = await as('bastien'), c = await as('claire'), n = await as('nina')
	const route = await fin('eauSallieres', 210), [lon, lat] = route[0]
	const encours = await n.get('poiAssignment.myCurrent', { operationId: op }); if (encours) await b.post('poiAssignment.unassign', { id: encours.id })
	sql(`update solo_outings set next_check_in_due_at = now() + interval '24 minutes' where ${sortie};`)
	// Le bouton SOS recouvre « Démarrer la navigation » : coupé pour cette prise seulement.
	await c.post('operation.update', { id: op, sosEnabled: false })
	try {
		gps(lat, lon)
		// L'app garde l'ancien réglage du SOS : il faut la relancer.
		execFileSync('node', ['prep-carte.mjs'], { env: { ...process.env, PINCH: '0.7' } })
		// Un simulateur n'a pas d'accéléromètre : sans cela le suivi se croit immobile.
		console.log(execFileSync('node', ['js.mjs', "(()=>{const m=[...__r.getModules()].find(([i,x])=>/react-native-background-geolocation\\/src\\/index\\.[jt]s$/.test(x.verboseName||''));if(!m)return 'introuvable';const d=__r(m[0]);(d.default||d).changePace(true);return 'en mouvement'})()"], { encoding: 'utf8' }))
		if (await exists('#sos-button')) throw new Error('le bouton SOS est encore là')
		await film('07-destination-et-navigation', async (dit) => {
			await b.post('poiAssignment.assign', { assetId: moyen, poiId: etat.poi.eauSallieres })
			await find('#map-navigation-toggle', 15); dit('destination'); await sleep(3)
			await tap('#map-navigation-toggle'); dit('navigation'); await sleep(1.2)
			simctl('location', UDID, 'start', '--speed=10', '--interval=1', ...route.map(([x, y]) => `${y},${x}`))
			for (let i = 0; i < 60; i++) { const d = await n.get('poiAssignment.myCurrent', { operationId: op }); if (!d || d.arrivedAt) break; await sleep(0.5) }
			dit('arrivée'); await sleep(3.5)
		})
	} finally { await c.post('operation.update', { id: op, sosEnabled: true }) }
}
P['10'] = async () => {
	const { lat, lon } = etat.final.valcroissant; gps(lat, lon)
	const { execFileSync } = await import('node:child_process'); execFileSync('node', ['prep-carte.mjs', '--rues'])
	// Une carte déjà téléchargée est supprimée d'abord ; puis on rend la zone large, que le retour de position a pu recadrer.
	await tap('#map-settings-trigger'); await sleep(1)
	if (await exists('#offline-pack-delete')) { await tap('#offline-pack-delete'); await tap('#offline-pack-delete-confirm'); await find('#offline-pack-download', 8) }
	await tap('#map-settings-trigger'); await sleep(0.5)
	await cmd({ op: 'pinch', id: 'map-libre-map', scale: 0.75, v: -1 }); await sleep(3)
	// Cache de cartes vidé, sinon le téléchargement est instantané.
	console.log(execFileSync('node', ['js.mjs', "(()=>{for(const [i,x] of __r.getModules()){if(!/OfflineManager\\.[jt]sx?$/.test(x.verboseName||''))continue;const o=__r(i);const m=o.OfflineManager||o.default;if(m&&m.clearAmbientCache){m.clearAmbientCache();return 'cache vidé'}}return 'introuvable'})()"], { encoding: 'utf8' }))
	await sleep(1.5)
	await film('10-carte-hors-ligne', async (dit) => {
		await tap('#map-settings-trigger'); await sleep(1); await tap('#offline-pack-download', { gap: 2 }); dit('téléchargement')
		await find('#offline-pack-delete', 60); dit('prête'); await sleep(2.5); await tap('#map-settings-trigger'); await sleep(1)
	})
}
for (const n of process.argv.slice(2)) await P[n]()
process.exit()
