// Bootstrap du premier Instance Manager. Résout le
// paradoxe de bootstrap : sur une instance vierge, personne n'est Instance
// Manager, donc personne ne peut en désigner un via l'UI. Au démarrage de
// l'API, si la table `instance_managers` est encore vide et que
// `FAUFIL_INITIAL_INSTANCE_MANAGER_EMAIL` désigne un compte existant, on promeut
// ce compte — une seule fois, jamais ensuite.
//
// Décisions actées :
// - Appliqué uniquement si AUCUN Instance Manager n'existe encore : idempotent,
//   ne réécrit jamais un état existant (un retrait volontaire du dernier IM via
//   une future UI ne doit pas être ré-annulé au prochain reboot — mais le
//   garde-fou qui interdit de retirer le dernier IM rend ce cas improbable).
// - Ne crée jamais de compte : un compte existant est requis,
//   sinon no-op + avertissement loggé.
// - Variable absente → no-op silencieux (comportement par défaut).
// - `grantedByUserId` laissé null : un IM amorcé n'a pas de granter (le schéma
//   `instance_managers` prévoit explicitement ce cas).

import { db, eq, instanceManagers, users } from '@faufil/db'
import { serverConfig } from '@faufil/domain'

export async function bootstrapInstanceManager(
	email = serverConfig().initialInstanceManagerEmail,
): Promise<void> {
	const trimmed = email?.trim()
	if (!trimmed) return

	// Idempotent : dès qu'un Instance Manager existe, on ne touche à rien.
	const [existing] = await db
		.select({ userId: instanceManagers.userId })
		.from(instanceManagers)
		.limit(1)
	if (existing) return

	// Better Auth stocke l'email normalisé en minuscules à l'inscription — on
	// normalise l'entrée de la même façon pour éviter un faux "compte introuvable".
	const [user] = await db
		.select({ id: users.id })
		.from(users)
		.where(eq(users.email, trimmed.toLowerCase()))
	if (!user) {
		console.warn(
			`[bootstrap] FAUFIL_INITIAL_INSTANCE_MANAGER_EMAIL="${trimmed}" ne correspond à aucun compte — aucun Instance Manager créé (un compte existant est requis).`,
		)
		return
	}

	await db.insert(instanceManagers).values({ userId: user.id })
	console.info(`[bootstrap] "${trimmed}" promu Instance Manager (l'instance n'en avait aucun).`)
}
