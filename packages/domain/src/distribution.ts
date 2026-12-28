import { z } from 'zod'

// §9 — la Répartition : « Nouveau routage ». `propose` n'écrit rien et
// renvoie, par Moyen, l'ordre de passage ; `apply` rejoue cette proposition dans une
// transaction après avoir revérifié l'état (`stateToken`).

// Pourquoi un POI ressort « non attribué ».
export const distributionUnassignedReasonSchema = z.enum([
	// Aucun Moyen coché ne peut l'atteindre (cellule `null` de la matrice, hors réseau routier).
	'unreachable',
	// Pas de coordonnées.
	'no_position',
	// C'est la Dépêche active d'un Moyen : une Répartition ne la reprend jamais (§4).
	'already_dispatched',
	// Planifié dans la Tournée d'un Moyen non coché : ce Moyen n'est pas touché (§11).
	'planned_elsewhere',
	// Aucun Moyen coché n'est utilisable.
	'no_asset',
	// Introuvable dans l'Opération, ou archivé.
	'not_found',
])
export type DistributionUnassignedReason = z.infer<typeof distributionUnassignedReasonSchema>

// Pourquoi un Moyen coché est exclu du calcul.
export const distributionExcludedReasonSchema = z.enum([
	// En Pause (`unavailable`).
	'paused',
	'out_of_service',
	// Profil `nautical` ou `aerial` : pas d'itinéraire routier.
	'no_route_profile',
	// L'ORS de l'instance ne sert pas ce profil, ou ne répond pas.
	'profile_unavailable',
	// Position hors de l'emprise déclarée de l'ORS : on écarte ce Moyen seul.
	'outside_coverage',
	// Aucune position connue pour partir.
	'no_position',
	'not_found',
])
export type DistributionExcludedReason = z.infer<typeof distributionExcludedReasonSchema>

export const distributionChangeSchema = z.enum(['added', 'moved', 'kept'])
export type DistributionChange = z.infer<typeof distributionChangeSchema>

export const distributionProposedStopSchema = z.object({
	poiId: z.string().uuid(),
	pinned: z.boolean(),
	// Heure d'arrivée estimée ; null quand le trajet jusqu'ici n'a pas de durée connue.
	eta: z.date().nullable(),
	// Par rapport à la Tournée existante du Moyen : `added` (nouveau dans cette Tournée),
	// `moved` (déjà dans la Tournée, autre rang), `kept` (même rang).
	change: distributionChangeSchema,
})
export type DistributionProposedStop = z.infer<typeof distributionProposedStopSchema>

export const distributionProposedTourSchema = z.object({
	assetId: z.string().uuid(),
	// Dépêche active (tête figée), jamais touchée.
	headPoiId: z.string().uuid().nullable(),
	stops: z.array(distributionProposedStopSchema),
	// POI qui quittent cette Tournée (remis à un autre Moyen, ou non attribués).
	removedPoiIds: z.array(z.string().uuid()),
	totalDurationSeconds: z.number().nonnegative(),
	totalDistanceMeters: z.number().nonnegative(),
})
export type DistributionProposedTour = z.infer<typeof distributionProposedTourSchema>

export const distributionProposalSchema = z.object({
	tours: z.array(distributionProposedTourSchema),
	unassigned: z.array(
		z.object({ poiId: z.string().uuid(), reason: distributionUnassignedReasonSchema }),
	),
	excluded: z.array(
		z.object({ assetId: z.string().uuid(), reason: distributionExcludedReasonSchema }),
	),
	// Empreinte de l'état dont la proposition est partie ; `apply` refuse si elle a changé.
	stateToken: z.string(),
})
export type DistributionProposal = z.infer<typeof distributionProposalSchema>

export const distributionProposeInputSchema = z.object({
	operationId: z.string().uuid(),
	assetIds: z.array(z.string().uuid()).min(1).max(100),
	poiIds: z.array(z.string().uuid()).max(1000),
})

export const distributionApplyInputSchema = z.object({
	operationId: z.string().uuid(),
	stateToken: z.string(),
	// Les mêmes sélections que `propose` : elles bornent ce que l'empreinte couvre.
	assetIds: z.array(z.string().uuid()).min(1).max(100),
	poiIds: z.array(z.string().uuid()).max(1000),
	// L'ordre à écrire, par Moyen (les POI planifiés seulement, la tête n'en fait pas partie).
	tours: z.array(z.object({ assetId: z.string().uuid(), poiIds: z.array(z.string().uuid()) })),
})
