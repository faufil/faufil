import { generateId } from '@faufil/domain'
import { eq } from 'drizzle-orm'

import { type DbConnection, mainConnection } from './db-connection'
import {
	assetStatusDefinitions,
	assetTypes,
	assets,
	authOrganizations,
	operations,
	organizations,
	positions,
} from './schema'

// Pourquoi ce script existe — le convoi de verrous TimescaleDB (run CI #31492823644).
//
// `positions` est une hypertable TimescaleDB. Quand un INSERT tombe dans
// une fenêtre temporelle où aucun *chunk* n'existe encore, TimescaleDB crée le chunk
// à la volée, et cette création appelle `lock_referenced_tables()` : elle prend un
// **ShareRowExclusiveLock sur chaque table référencée par une FK de `positions`** —
// `users`, `operations`, `assets`, `trackers` (vérifié sur timescaledb 2.28.3).
//
// Ce mode conflictualise avec le RowExclusiveLock que prend n'importe quel
// INSERT/UPDATE/DELETE ordinaire sur ces tables. Et comme la file d'attente des
// verrous Postgres est FIFO, une demande de ShareRowExclusiveLock *en attente*
// bloque aussi toutes les demandes qui arrivent derrière elle, y compris celles qui
// ne conflictualisent avec personne. Résultat en CI : un seul `INSERT INTO positions`
// coincé derrière une transaction d'écriture banale, et derrière lui la totalité des
// autres fichiers de tests — vitest parallélise les fichiers, turbo parallélise les
// paquets, et tout le monde tape la même base. Six tests sans rapport les uns avec
// les autres ont ainsi expiré ensemble à ~55 s (« Test timed out in 5000ms »), tous
// débloqués au même instant. Pas de deadlock (aucun cycle, donc aucun 40P01) : un
// simple embouteillage.
//
// C'est intermittent parce que tous les inserts de position des tests utilisent
// `new Date()` : sur une base fraîche, avec l'intervalle de chunk par défaut de 7
// jours, il n'y a **qu'une seule** création de chunk par run — une unique fenêtre de
// course, qui se referme dès qu'elle est passée.
//
// Le correctif : créer ce chunk *en série*, avant que le moindre test ne démarre.
// Plus aucun INSERT de test ne crée alors de chunk, `lock_referenced_tables()` ne
// tourne jamais pendant les tests, et le ShareRowExclusiveLock n'existe plus.
// Appelé depuis la CI (juste après `db:migrate`), depuis le `globalSetup` vitest de
// `@faufil/db` et, pour `@faufil/shared`, sur la base modèle que chaque processus
// de test copie (test-databases.ts) : `pnpm test` est protégé partout.
//
// Pas de test dédié ici, délibérément : l'exercer depuis la suite ferait naître un
// chunk *pendant* les tests parallèles — exactement la course qu'on supprime. Le
// filet est ailleurs : `pnpm typecheck` casse si une colonne NOT NULL sans défaut
// apparaît dans le semis (les `values()` drizzle ci-dessous sont typés), et l'étape
// CI `db:warm-chunk` échoue bruyamment, avant les tests, si le semis casse à
// l'exécution (nouvelle CHECK, nouvelle FK…).

// Les instants à couvrir. Tous les tests insèrent à `new Date()`, donc le chunk de
// « maintenant » suffit dans le cas courant ; la marge de ±15 min couvre le cas où un
// run enjambe une frontière de chunk (jeudi 00:00 UTC avec l'intervalle de 7 jours),
// où un second chunk naîtrait en plein milieu de la suite.
const MARGIN_MS = 15 * 60 * 1000

function targetInstants(now = new Date()): Date[] {
	return [new Date(now.getTime() - MARGIN_MS), now, new Date(now.getTime() + MARGIN_MS)]
}

async function instantsMissingAChunk(pool: DbConnection['pool'], instants: Date[]) {
	const missing: Date[] = []
	for (const instant of instants) {
		const { rows } = await pool.query<{ count: number }>(
			`SELECT COUNT(*)::int AS count
			   FROM timescaledb_information.chunks
			  WHERE hypertable_name = 'positions'
			    AND range_start <= $1::timestamptz
			    AND range_end   >  $1::timestamptz`,
			[instant.toISOString()],
		)
		if (rows[0].count === 0) missing.push(instant)
	}
	return missing
}

/**
 * Crée, en série, les chunks `positions` que la suite de tests va toucher.
 *
 * Idempotent et bon marché : si les chunks existent déjà (cas normal d'une base de
 * dev réutilisée), on ne fait que trois COUNT et on sort. Sinon on sème le minimum
 * de lignes qu'exigent les FK NOT NULL de `positions` (organisation → opération →
 * type/statut de moyen → moyen), on insère une position par fenêtre manquante, puis
 * on supprime tout : la création du chunk n'est **pas** annulable par ROLLBACK, mais
 * elle survit à la suppression de ses lignes — c'est exactement ce qu'on veut.
 */
export async function warmPositionsChunks(now = new Date(), { db, pool } = mainConnection) {
	const missing = await instantsMissingAChunk(pool, targetInstants(now))
	if (missing.length === 0) return []

	const suffix = crypto.randomUUID()
	const authOrganizationId = `chunk-warmup-${suffix}`
	const organizationId = generateId()
	const operationId = generateId()
	const statusId = generateId()
	const assetTypeId = generateId()
	const assetId = generateId()

	await db.insert(authOrganizations).values({
		id: authOrganizationId,
		name: 'chunk warm-up',
		slug: authOrganizationId,
		createdAt: new Date(),
	})
	await db.insert(organizations).values({
		id: organizationId,
		betterAuthOrganizationId: authOrganizationId,
		name: 'chunk warm-up',
		tag: `WARMUP-${suffix}`,
	})
	await db.insert(operations).values({
		id: operationId,
		name: 'chunk warm-up',
		owningOrganizationId: organizationId,
		type: 'REAL',
	})
	await db
		.insert(assetStatusDefinitions)
		.values({ id: statusId, operationId, label: 'chunk warm-up', color: '#000000' })
	await db.insert(assetTypes).values({
		id: assetTypeId,
		operationId,
		name: 'chunk warm-up',
		profile: 'vehicle',
		icon: 'Car',
	})
	await db.insert(assets).values({
		id: assetId,
		operationId,
		organizationId,
		name: 'chunk warm-up',
		assetTypeId,
		statusId,
	})

	try {
		// Une position par fenêtre manquante — c'est cet INSERT qui déclenche la
		// création du chunk (et son ShareRowExclusiveLock), ici sans concurrence.
		await db.insert(positions).values(
			missing.map((capturedAt) => ({
				id: generateId(),
				operationId,
				assetId,
				lat: 0,
				lon: 0,
				accuracy: 1,
				capturedAt,
				receivedAt: capturedAt,
			})),
		)
	} finally {
		// L'opération cascade sur moyens/types/statuts/positions ; l'organisation
		// Better Auth cascade sur `organizations`. Le chunk, lui, reste.
		await db.delete(operations).where(eq(operations.id, operationId))
		await db.delete(authOrganizations).where(eq(authOrganizations.id, authOrganizationId))
	}

	return missing
}

if (require.main === module) {
	warmPositionsChunks()
		.then(async (created) => {
			await mainConnection.pool.end()
			console.log(
				created.length === 0
					? 'positions chunks already present — nothing to warm.'
					: `Warmed ${created.length} positions chunk window(s): ${created
							.map((d) => d.toISOString())
							.join(', ')}`,
			)
			process.exit(0)
		})
		.catch(async (error) => {
			await mainConnection.pool.end().catch(() => {})
			console.error(error)
			process.exit(1)
		})
}
