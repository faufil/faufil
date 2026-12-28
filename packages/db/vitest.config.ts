import { defineConfig } from 'vitest/config'

// `globalSetup` s'exécute une seule fois, en série, avant que le moindre fichier de
// test ne démarre — c'est précisément la propriété recherchée : il crée les chunks
// TimescaleDB de `positions` et `asset_position_history` hors de toute
// concurrence, pour qu'aucun INSERT de test n'ait à le faire (et donc à prendre le
// ShareRowExclusiveLock qui met toute la suite en file d'attente). Voir
// src/warm-positions-chunk.ts pour le détail du mécanisme, et
// src/vitest-global-setup.ts pour pourquoi c'est un seul fichier combiné plutôt que
// deux entrées `globalSetup` (elles partageraient le même `pool` et la seconde
// fermerait une connexion déjà fermée par la première). En CI, la même chose est
// faite par des étapes dédiées après `db:migrate`, qui couvrent aussi les paquets
// voisins lancés en parallèle par turbo.
export default defineConfig({
	test: {
		globalSetup: ['./src/vitest-global-setup.ts'],
	},
})
