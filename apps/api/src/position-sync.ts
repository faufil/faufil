// L'ingestion REST du service HTTP natif du SDK de localisation
// (transistorsoft). Route Hono et non procédure tRPC : le SDK émet son propre
// format JSON depuis du code natif, il ne parle pas tRPC et ne peut pas apprendre à le
// faire. Même justification que uploads.ts / waitlist.ts.
//
// Trois règles de ce transport, toutes contre-intuitives pour une API REST, toutes issues
// d'un post-mortem : la première version de cette route les ignorait et ne
// transmettait aucune position :
//
//   1. **Le corps est un tableau SOUS une propriété racine.** Avec `batchSync: true`, le
//      SDK poste `{"location": [ … ]}` ; avec `batchSync: false`, `{"location": { … }}`.
//      Pas une liste d'enveloppes. La propriété racine est `location` tant que
//      `http.rootProperty` n'est pas configuré autrement côté client.
//   2. **Le code HTTP pilote la file de l'appareil, il ne décrit pas la requête.** Le SDK
//      ne détruit un enregistrement de sa base SQLite native que sur 2xx. Sur tout
//      non-2xx il le remet en file ET arrête son service HTTP, réessayant jusqu'à
//      `maxDaysToPersist`. Un rejet DÉFINITIF doit donc répondre 2xx, sinon un seul
//      mauvais enregistrement bloque toute la remontée de l'appareil jusqu'à expiration.
//      Seuls les échecs TRANSITOIRES (jeton expiré, panne serveur) répondent non-2xx,
//      parce que là le réessai est exactement ce qu'on veut.
//   3. **Le corps de la réponse porte le verdict.** Puisqu'un lot ignoré répond 2xx
//      (règle 2), `onHttp.success` ne veut plus dire « position retenue ». Le client lit
//      `accepted` pour savoir s'il peut avancer la marque « dernière transmission »,
//      dont la valeur est justement d'exposer un silence qui s'allonge.

import { auth } from '@faufil/db'
import {
	positionReportInputSchema,
	sdkBatteryLevelPercent,
	sdkPositionMeasure,
	sdkSensorValueOrNull,
} from '@faufil/domain'
import {
	type OperationIngestWindow,
	type PauseInterval,
	insertAndPublishPositions,
	outsideIngestWindow,
	recordPositionMeasuresInBackground,
	resolveAssetPauseIntervals,
	resolveReportTarget,
	wasCapturedDuringPause,
} from '@faufil/shared'
import { Hono } from 'hono'
import { z } from 'zod'

export const positionSync = new Hono()

// Le relevé tel que le SDK l'émet. Délibérément permissif sur tout ce qu'on n'utilise pas
// (`uuid`, `event`, `odometer`, `activity`, `is_moving`, `mock`…) : le SDK enrichit ce
// payload au fil de ses versions, et rejeter un lot entier pour un champ inconnu serait,
// vu la règle 2, une façon de bloquer la remontée d'un appareil à la première montée de
// version.
const sdkLocationSchema = z.object({
	coords: z.object({
		latitude: z.number(),
		longitude: z.number(),
		accuracy: z.number(),
		heading: z.number().nullish(),
		speed: z.number().nullish(),
	}),
	battery: z.object({ level: z.number().nullish() }).nullish(),
	timestamp: z.string(),
	// `extras` est fusionné par le SDK dans CHAQUE relevé et persisté avec lui en base
	// native — ce n'est pas un en-tête de lot. Deux relevés d'un même POST peuvent donc
	// porter deux Opérations différentes si l'affectation a changé pendant qu'ils
	// attendaient en file, ce dont le regroupement plus bas tient compte.
	// `operationId` est typé `string` ici, pas `uuid` : la validation de forme se fait au
	// regroupement, par relevé. Le mettre dans ce schéma ferait échouer le lot ENTIER sur un
	// seul id malformé, alors que le SDK poste jusqu'à `maxBatchSize` relevés d'un coup —
	// une position valide n'a pas à être perdue à cause de sa voisine.
	extras: z.object({ operationId: z.string().optional() }).nullish(),
})

// L'enveloppe est parsée à part, et volontairement large : chaque relevé est ensuite validé
// SÉPARÉMENT contre `sdkLocationSchema`. Valider le tableau d'un bloc ferait qu'un unique
// relevé corrompu emporte tous ses voisins valides — même raisonnement que pour
// `operationId` ci-dessus, et même famille de problème que la règle 2.
const sdkEnvelopeSchema = z.object({
	location: z.union([z.record(z.unknown()), z.array(z.record(z.unknown()))]),
})

// `raw` garde le relevé tel qu'il est arrivé : le schéma retire les champs qu'il ne connaît
// pas, dont ceux que lisent les Mesures du téléphone.
type SdkLocation = z.infer<typeof sdkLocationSchema> & { raw: unknown }

// Pourquoi un lot ne peut pas être retenu. Repris tel quel dans le corps de la réponse,
// donc lisible dans le journal `field-debug` de l'App Terrain sans décodage.
type IgnoreReason =
	| 'invalid-payload'
	| 'missing-operation-id'
	| 'invalid-operation-id'
	| 'no-active-assignment'
	| 'paused'
	// Distinct from `paused` above: the Asset isn't paused *now*, but
	// this reading's own `capturedAt` falls inside a Pause interval the Journal shows it
	// went through in the past (native-SDK backlog caught up after a Pause was lifted).
	| 'paused-at-capture'
	// Captured after the closure, or before the opening (a queue piled up in preparation).
	// Final like the others (2xx), so the SDK empties its queue instead of retrying forever.
	| 'operation-closed'
	| 'operation-not-open'
	| 'invalid-reading'

interface SyncOutcome {
	accepted: number
	stored: number
	ignored: number
	reasons: Partial<Record<IgnoreReason, number>>
}

function emptyOutcome(): SyncOutcome {
	return { accepted: 0, stored: 0, ignored: 0, reasons: {} }
}

function ignore(outcome: SyncOutcome, reason: IgnoreReason, count: number): void {
	if (count <= 0) return
	outcome.ignored += count
	outcome.reasons[reason] = (outcome.reasons[reason] ?? 0) + count
}

// Le vocabulaire du SDK traduit vers celui du domaine. Les deux conversions qui comptent
// (`sdkSensorValueOrNull`, `sdkBatteryLevelPercent`) vivent dans @faufil/domain, partagées
// avec le `toReading` de l'App Terrain : les redériver ici est exactement l'erreur qui
// avait écrit une fraction 0.0–1.0 dans un champ contractualisé en entier 0–100.
//
// Le résultat repasse par `positionReportInputSchema` plutôt que d'aller directement à
// l'ingestion, pour que les invariants du domaine (`accuracy` strictement positif,
// `batteryLevel` entier borné) s'appliquent à ce chemin comme à `position.report`.
function toReportInput(operationId: string, location: SdkLocation) {
	return positionReportInputSchema.safeParse({
		operationId,
		lat: location.coords.latitude,
		lon: location.coords.longitude,
		accuracy: location.coords.accuracy,
		heading: sdkSensorValueOrNull(location.coords.heading),
		speed: sdkSensorValueOrNull(location.coords.speed),
		batteryLevel: sdkBatteryLevelPercent(location.battery?.level),
		capturedAt: new Date(location.timestamp),
	})
}

function groupByOperation(raw: readonly unknown[], outcome: SyncOutcome) {
	// Regroupement par Opération plutôt que « on lit `extras` du premier et on suppose le
	// reste identique ». Les `extras` étant persistés par relevé, un lot qui a attendu en
	// file pendant un changement d'affectation contient réellement deux Opérations —
	// l'attribuer en bloc à la première rangerait des positions sous la mauvaise Opération,
	// en silence.
	//
	// Chaque relevé est validé pour lui-même : un voisin corrompu ne coûte que sa propre
	// place dans le lot.
	const byOperation = new Map<string, SdkLocation[]>()
	for (const candidate of raw) {
		const parsed = sdkLocationSchema.safeParse(candidate)
		if (!parsed.success) {
			ignore(outcome, 'invalid-reading', 1)
			continue
		}
		const location = { ...parsed.data, raw: candidate }
		const operationId = location.extras?.operationId
		if (!operationId) {
			ignore(outcome, 'missing-operation-id', 1)
			continue
		}
		// Non-uuid : `resolveReportTarget` compare cet id à une colonne `uuid`, ce qui
		// ferait échouer la requête plutôt que rejeter le relevé. Écarté ici, seul.
		if (!z.string().uuid().safeParse(operationId).success) {
			ignore(outcome, 'invalid-operation-id', 1)
			continue
		}
		const group = byOperation.get(operationId)
		if (group) group.push(location)
		else byOperation.set(operationId, [location])
	}

	return byOperation
}

// Les relevés d'un groupe que l'Opération accepte, et la Mesure du téléphone de chacun.
function acceptedReadings(
	operationId: string,
	group: readonly SdkLocation[],
	window: OperationIngestWindow,
	pauseIntervals: PauseInterval[],
	outcome: SyncOutcome,
) {
	const readings = []
	const measures = []
	for (const location of group) {
		const reading = toReportInput(operationId, location)
		if (!reading.success) {
			ignore(outcome, 'invalid-reading', 1)
			continue
		}
		const outside = outsideIngestWindow(window, reading.data.capturedAt)
		if (outside) {
			ignore(outcome, `operation-${outside}`, 1)
			continue
		}
		if (wasCapturedDuringPause(pauseIntervals, reading.data.capturedAt)) {
			ignore(outcome, 'paused-at-capture', 1)
			continue
		}
		readings.push({
			lat: reading.data.lat,
			lon: reading.data.lon,
			accuracy: reading.data.accuracy,
			heading: reading.data.heading ?? null,
			speed: reading.data.speed ?? null,
			batteryLevel: reading.data.batteryLevel ?? null,
			capturedAt: reading.data.capturedAt,
		})
		measures.push({
			capturedAt: reading.data.capturedAt,
			batteryLevel: reading.data.batteryLevel ?? null,
			measure: sdkPositionMeasure(location.raw),
		})
	}
	return { readings, measures }
}

async function storeGroup(
	userId: string,
	operationId: string,
	group: readonly SdkLocation[],
	outcome: SyncOutcome,
): Promise<void> {
	const target = await resolveReportTarget(userId, operationId)

	// Les deux rejets définitifs. `no-active-assignment` reste une erreur côté tRPC,
	// mais sur ce transport la traiter comme telle bloquerait la file de
	// l'appareil pour de bon : un équipage désaffecté n'obtiendrait plus jamais aucune
	// remontée, même après réaffectation.
	if (target.outcome === 'no-active-assignment') {
		ignore(outcome, 'no-active-assignment', group.length)
		return
	}
	// Pause `unavailable` : rien n'est enregistré, rien n'est
	// diffusé. Le serveur est l'autorité, y compris quand la vue client du statut
	// retarde, ce qui est le cas nominal maintenant que l'émetteur est natif.
	if (target.outcome === 'paused') {
		ignore(outcome, 'paused', group.length)
		return
	}

	// The group-level `paused` check above only catches an Asset
	// paused RIGHT NOW; it can't catch a native-SDK batch that caught up its offline
	// backlog after a Pause already ended. Computed once per group: every reading in
	// it shares the same `target.assetId` (one active Assignment per user per
	// Operation), so this is one Journal read for however many readings the batch
	// carries, not one per reading.
	const pauseIntervals = await resolveAssetPauseIntervals(target.assetId)

	const { readings, measures } = acceptedReadings(
		operationId,
		group,
		target.window,
		pauseIntervals,
		outcome,
	)
	if (readings.length === 0) return

	// `stored` peut être inférieur à `accepted` sans que rien n'aille mal : l'index
	// unique des positions absorbe un lot que le SDK a réémis après un timeout réseau. Les
	// deux compteurs sont distincts pour que ce cas soit visible dans le journal
	// plutôt que confondu avec une perte.
	const stored = await insertAndPublishPositions({
		operationId,
		assetId: target.assetId,
		userId,
		trackerId: null,
		// Segment de topic opaque : l'id du membre d'équipage qui remonte, comme
		// `position.report`.
		topicSegment: userId,
		readings,
	})
	outcome.accepted += readings.length
	outcome.stored += stored
	// Sans l'attendre : une erreur ici ne coûte jamais une position.
	recordPositionMeasuresInBackground({
		userId,
		operationId,
		readings: measures,
	})
}

positionSync.post('/', async (c) => {
	// Échec TRANSITOIRE (règle 2) : un jeton expiré est précisément le cas où le réessai
	// du SDK est ce qu'on veut, une fois le jeton renouvelé côté client. Le plugin
	// `bearer` de Better Auth résout l'en-tête `Authorization: Bearer` que le SDK envoie.
	const session = await auth.api.getSession({ headers: c.req.raw.headers })
	if (!session) return c.json({ error: 'UNAUTHORIZED' }, 401)

	const body = await c.req.json().catch(() => null)
	const envelope = sdkEnvelopeSchema.safeParse(body)
	if (!envelope.success) {
		// Rejet définitif : réessayer ne rendra pas ce corps valide. 2xx, sinon la file de
		// l'appareil se bloque dessus (règle 2). Journalisé pour que ce ne soit pas
		// silencieux côté serveur — c'est le symptôme d'un client qui a dérivé.
		console.warn('[position-sync] unparseable SDK envelope', envelope.error.issues)
		const outcome = emptyOutcome()
		ignore(outcome, 'invalid-payload', 1)
		return c.json(outcome)
	}

	const raw = Array.isArray(envelope.data.location)
		? envelope.data.location
		: [envelope.data.location]
	const outcome = emptyOutcome()
	if (raw.length === 0) return c.json(outcome)

	const byOperation = groupByOperation(raw, outcome)
	for (const [operationId, group] of byOperation) {
		await storeGroup(session.user.id, operationId, group, outcome)
	}

	return c.json(outcome)
})
