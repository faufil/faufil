import { z } from 'zod'

// « Nouveau routage », étape 2 : l'ordre d'une Tournée changé à la main
// avant « Appliquer ». `evaluateOrder` calcule les heures de cet ordre tel quel, sans le
// réoptimiser, et n'écrit rien.

export const distributionEvaluateOrderInputSchema = z.object({
	operationId: z.string().uuid(),
	assetId: z.string().uuid(),
	// Les POI planifiés dans l'ordre choisi ; la Dépêche en cours n'en fait pas partie.
	poiIds: z.array(z.string().uuid()).min(1).max(1000),
})

export const distributionEvaluatedOrderSchema = z.discriminatedUnion('status', [
	z.object({
		status: z.literal('ok'),
		// Dans l'ordre reçu. `eta` est null quand le trajet jusqu'ici n'a pas de durée connue.
		stops: z.array(z.object({ poiId: z.string().uuid(), eta: z.date().nullable() })),
		totalDurationSeconds: z.number().nonnegative(),
		totalDistanceMeters: z.number().nonnegative(),
	}),
	// Le Moyen ne peut pas être routé (Pause, sans position, profil non servi, ORS absent) :
	// l'ordre reste possible, sans heures.
	z.object({ status: z.literal('unavailable') }),
])
export type DistributionEvaluatedOrder = z.infer<typeof distributionEvaluatedOrderSchema>
