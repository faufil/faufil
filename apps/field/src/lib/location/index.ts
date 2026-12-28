// Un seul provider. Le commutateur `LOCATION_PROVIDER` et son repli
// `foregroundOnlyProvider` ont été retirés avec le chemin d'envoi JavaScript : ce repli
// n'avait pas d'émetteur natif, et le conserver aurait signifié garder toute la file de
// retry JS vivante pour un mode que rien n'utilise en production (mis à jour).
//
// L'indirection reste : tout consomme `locationProvider` via l'interface, donc introduire
// un second backend un jour ne demande pas de réécrire ses appelants.
import { transistorsoftProvider } from './transistorsoft-provider'
import type { LocationProvider } from './types'

export const locationProvider: LocationProvider = transistorsoftProvider

export type { LocationProvider, LocationReading } from './types'
