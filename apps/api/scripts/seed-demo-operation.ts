// Seed d'une Opération de démo TRAINING crédible, pensée pour une démo prospect.
// Le décor (Opération, calques, catalogues, Zones, POI, Équipes, Moyens,
// lot d'import) vit dans un scénario YAML sous docs/scenarios/ plutôt qu'en dur
// ici — ce script ne fait que le charger, le valider, puis le poser via l'API publique.
//
// Parle UNIQUEMENT l'API publique, comme fake-positions.ts : le type `AppRouter` de
// @faufil/shared et rien du code serveur. Fonctionne donc contre n'importe quelle
// instance (dev locale ou cloud), avec les mêmes gardes serveur qu'un humain dans
// l'App PC.
//
//   pnpm --filter @faufil/api seed:demo -- --email=admin@... --password=... [--org-tag=TAG]
//     [--scenario=wetlands] [--force]
//
//   --scenario accepte un nom (résolu en docs/scenarios/<nom>.yaml, "wetlands" par
//   défaut) ou un chemin explicite (relatif au dépôt, ou absolu).
//   --force recrée même si une Opération du même nom existe déjà.
//
// VITE_API_URL / FAUFIL_WEB_ORIGIN pilotent la cible, comme pour fake:positions.
// À la fin, le script imprime l'URL publique en lecture seule (`/p/<id>#<secret>`),
// prête à envoyer à un prospect, et la commande fake:positions pour animer l'exercice
// en local (sur le cluster, le démon des positions factices prend le relais tout seul).

import type { AppRouter } from '@faufil/shared'
import { type TRPCClient, createTRPCClient, httpBatchLink } from '@trpc/client'
import { type DemoScenario, DemoScenarioError, loadDemoScenario } from './demo-scenario'
import { poseImportBatch, poseMapLayers } from './seed-demo-layers'

const API_URL = process.env.VITE_API_URL ?? 'http://localhost:3002'
const WEB_ORIGIN = process.env.FAUFIL_WEB_ORIGIN?.split(',')[0]?.trim() || 'http://localhost:5173'

function parseArgs(): Map<string, string | true> {
	const args = new Map<string, string | true>()
	for (const arg of process.argv.slice(2)) {
		if (!arg.startsWith('--')) continue
		const body = arg.slice(2)
		const eq = body.indexOf('=')
		if (eq === -1) args.set(body, true)
		else args.set(body.slice(0, eq), body.slice(eq + 1))
	}
	return args
}

// Même sign-in REST que fake-positions.ts — l'en-tête Origin satisfait trustedOrigins.
async function signIn(email: string, password: string): Promise<string> {
	const response = await fetch(`${API_URL}/api/auth/sign-in/email`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Origin: WEB_ORIGIN },
		body: JSON.stringify({ email, password }),
	})
	if (!response.ok) {
		throw new Error(`sign-in failed: ${response.status} ${await response.text()}`)
	}
	const cookies = response.headers.getSetCookie()
	if (cookies.length === 0) throw new Error('sign-in succeeded but no session cookie was returned')
	return cookies.map((cookie) => cookie.split(';')[0]).join('; ')
}
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: a top-to-bottom seeding script, each step uses the ids the step before it created
async function main() {
	const args = parseArgs()
	const email = args.get('email')
	const password = args.get('password')
	if (typeof email !== 'string' || typeof password !== 'string') {
		console.error(
			'Usage: seed:demo -- --email=<admin> --password=<...> [--org-tag=TAG] [--scenario=wetlands] [--force]',
		)
		process.exit(1)
	}

	// Valider le scénario avant tout appel réseau (critère d'acceptation) : un
	// scénario à moitié semé laisse une Opération bancale à nettoyer à la main, pire
	// qu'un scénario non semé.
	const scenarioArg = args.get('scenario')
	let scenario: DemoScenario
	try {
		scenario = loadDemoScenario(typeof scenarioArg === 'string' ? scenarioArg : 'wetlands')
	} catch (error) {
		if (!(error instanceof DemoScenarioError)) throw error
		console.error(error.message)
		process.exit(1)
	}

	const cookie = await signIn(email, password)
	const client: TRPCClient<AppRouter> = createTRPCClient<AppRouter>({
		links: [httpBatchLink({ url: `${API_URL}/trpc`, headers: () => ({ cookie }) })],
	})

	// L'Organisation propriétaire : --org-tag la désigne, sinon l'unique Organisation
	// du compte ; plusieurs sans --org-tag est une erreur explicite, pas un choix
	// silencieux.
	const organizations = await client.organization.list.query()
	const orgTag = args.get('org-tag')
	const organization =
		typeof orgTag === 'string'
			? organizations.find((org) => org.tag === orgTag)
			: organizations.length === 1
				? organizations[0]
				: undefined
	if (!organization) {
		console.error(
			typeof orgTag === 'string'
				? `Aucune Organisation avec le tag « ${orgTag} » pour ce compte.`
				: `Ce compte appartient à ${organizations.length} Organisations — précise --org-tag (${organizations.map((org) => org.tag).join(', ')}).`,
		)
		process.exit(1)
	}

	const existing = await client.operation.list.query({ owningOrganizationId: organization.id })
	const duplicate = existing.find((operation) => operation.name === scenario.operation.name)
	if (duplicate && !args.has('force')) {
		console.error(
			`« ${scenario.operation.name} » existe déjà (${duplicate.id}) — relance avec --force pour en créer une seconde.`,
		)
		process.exit(1)
	}

	console.log(`Organisation : ${organization.name} (${organization.tag})`)
	// Le catalogue de Templates vit sur l'Organisation, pas
	// l'Opération jetable ci-dessous.
	const layersCreated = await poseMapLayers(
		client,
		organization.id,
		organization.name,
		scenario.layers,
	)

	const operation = await client.operation.create.mutate({
		name: scenario.operation.name,
		owningOrganizationId: organization.id,
		type: scenario.operation.type,
		// operation.create always seeds one default Team; fold it into the first
		// crafted Team instead of leaving a stray untranslated "Team 1" next to the
		// scenario's own first Team.
		defaultTeamName: scenario.teams[0],
	})
	console.log(`Opération ${scenario.operation.type} créée : ${operation.id}`)

	// Le critère d'acceptation du ticket : vérifier que l'Opération
	// tout juste créée a bien reçu sa propre copie du catalogue de calques de
	// l'Organisation (operation.create copie les Templates dans la même transaction),
	// plutôt que de supposer silencieusement que la copie a eu lieu. C'est le test de
	// bout en bout le moins cher de ce ticket.
	const operationLayers = await client.mapLayer.list.query({ operationId: operation.id })
	if (operationLayers.length !== scenario.layers.length) {
		throw new Error(
			`l'Opération a reçu ${operationLayers.length} calque(s), ${scenario.layers.length} attendu(s) depuis le catalogue de l'Organisation — la copie Template→copie n'a pas eu lieu comme prévu`,
		)
	}
	console.log(`${operationLayers.length} calque(s) copié(s) sur l'Opération`)

	const poiTypeIdByKey = new Map<string, string>()
	for (const type of scenario.poiTypes) {
		const created = await client.poiType.create.mutate({
			operationId: operation.id,
			name: type.name,
			icon: type.icon,
			color: type.color,
			...(type.dangerous !== undefined ? { dangerous: type.dangerous } : {}),
		})
		poiTypeIdByKey.set(type.key, created.id)
	}

	const zoneTypeIdByKey = new Map<string, string>()
	for (const type of scenario.zoneTypes) {
		const created = await client.zoneType.create.mutate({
			operationId: operation.id,
			name: type.name,
			strokeColor: type.strokeColor,
			strokeStyle: type.strokeStyle,
			strokeWidth: type.strokeWidth,
			...(type.fillColor !== undefined ? { fillColor: type.fillColor } : {}),
			defaultKind: type.defaultKind,
		})
		zoneTypeIdByKey.set(type.key, created.id)
	}

	for (const zone of scenario.zones) {
		const zoneTypeId = zoneTypeIdByKey.get(zone.type)
		if (!zoneTypeId) throw new Error(`type de Zone inconnu: ${zone.type}`)
		await client.zone.create.mutate({
			operationId: operation.id,
			name: zone.name,
			zoneTypeId,
			geometry: { type: 'Polygon', coordinates: [zone.ring] },
		})
	}
	if (scenario.zones.length > 0) console.log(`${scenario.zones.length} secteurs (Zones) posés`)

	for (const poi of scenario.pois) {
		const poiTypeId = poiTypeIdByKey.get(poi.type)
		if (!poiTypeId) throw new Error(`type de POI inconnu: ${poi.type}`)
		await client.poi.create.mutate({
			operationId: operation.id,
			name: poi.name,
			poiTypeId,
			lat: poi.lat,
			lon: poi.lon,
		})
	}
	if (scenario.pois.length > 0) console.log(`${scenario.pois.length} POI posés`)

	// Les lots d'import, distincts des POI/Zones posés à la main ci-dessus.
	const createdImportBatches: Array<{ name: string; poiCount: number; zoneCount: number }> = []
	for (const batch of scenario.importBatches) {
		const batchZoneTypeId = batch.zoneType ? zoneTypeIdByKey.get(batch.zoneType) : undefined
		if (batch.zoneType && !batchZoneTypeId)
			throw new Error(`type de Zone inconnu: ${batch.zoneType}`)
		const pois = batch.pois.map((poi) => {
			const poiTypeId = poiTypeIdByKey.get(poi.type)
			if (!poiTypeId) throw new Error(`type de POI inconnu: ${poi.type}`)
			return { name: poi.name, poiTypeId, lat: poi.lat, lon: poi.lon }
		})
		const zones = batch.zones.map((zone) => ({
			name: zone.name,
			geometry: { type: 'Polygon' as const, coordinates: [zone.ring] },
		}))
		const importBatch = await poseImportBatch(client, operation.id, {
			name: batch.name,
			sourceFilename: batch.sourceFilename,
			format: batch.format,
			pois,
			zones,
			...(batchZoneTypeId ? { zoneTypeId: batchZoneTypeId } : {}),
		})
		createdImportBatches.push({
			name: importBatch.name,
			poiCount: pois.length,
			zoneCount: zones.length,
		})
	}

	const teamIdByName = new Map<string, string>()
	// The default Team seeded by operation.create above already covers scenario.teams[0]
	// (via defaultTeamName) — pick it up instead of creating a duplicate.
	if (scenario.teams.length > 0) {
		const seededTeams = await client.team.list.query({ operationId: operation.id })
		const defaultTeam = seededTeams.find((team) => team.name === scenario.teams[0])
		if (defaultTeam) teamIdByName.set(scenario.teams[0], defaultTeam.id)
	}
	for (const name of scenario.teams) {
		if (teamIdByName.has(name)) continue
		const team = await client.team.create.mutate({
			operationId: operation.id,
			organizationId: organization.id,
			name,
		})
		teamIdByName.set(name, team.id)
	}

	// Les Moyens naissent par tracker.spawnFakes : chacun porte un faux Tracker
	// que le démon fake-positions anime tant que l'Opération est ACTIVE. Ils
	// sont ensuite renommés et rangés en Équipes — indistinguables de Moyens réels.
	const fakes = await client.tracker.spawnFakes.mutate({
		operationId: operation.id,
		count: scenario.crews.length,
		centerLat: scenario.operation.center.lat,
		centerLon: scenario.operation.center.lon,
		radiusMeters: scenario.operation.crewSpawnRadiusMeters,
	})
	for (const [index, fake] of fakes.entries()) {
		const crew = scenario.crews[index]
		if (!crew) continue
		await client.asset.update.mutate({
			id: fake.assetId,
			name: crew.name,
			teamId: crew.team ? (teamIdByName.get(crew.team) ?? null) : null,
		})
	}
	console.log(`${fakes.length} Moyens (faux trackers) créés et rangés en Équipes`)

	await client.operation.update.mutate({ id: operation.id, status: 'ACTIVE' })

	const publicLink = await client.operationPublicLink.create.mutate({
		operationId: operation.id,
		label: 'Lien de démo (seed)',
	})
	const publicUrl = publicLink.secret
		? `${WEB_ORIGIN}/p/${operation.id}#${publicLink.secret}`
		: '(secret non retourné — récupère le lien dans Paramètres › Membres)'

	console.log('')
	console.log('— Terminé —')
	console.log(`Opération : ${scenario.operation.name}`)
	console.log(`Workspace : ${WEB_ORIGIN}/operations/${operation.id}`)
	console.log(`Lien public (lecture seule, à envoyer au prospect) : ${publicUrl}`)
	console.log(`Calques : ${scenario.layers.length} sur l'Organisation (${layersCreated} posé(s))`)
	for (const batch of createdImportBatches) {
		console.log(
			`Lot d'import : « ${batch.name} » — ${batch.poiCount} POI, ${batch.zoneCount} Zone(s)`,
		)
	}
	console.log('')
	console.log('Animation des positions :')
	console.log('  • cluster : le démon fake-positions prend l’exercice tout seul ;')
	console.log('  • local  :')
	console.log(
		`    pnpm --filter @faufil/api fake:positions -- --email=${email} --password=... --operationId=${operation.id} --speedKmh=5 --wanderRadiusMeters=800`,
	)
}

main().catch((error) => {
	console.error(error)
	process.exit(1)
})
