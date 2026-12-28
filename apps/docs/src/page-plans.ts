// Plan de page des cinq rubriques par fonctionnalité, en français et en anglais.

export const PLAN = [
	'À quoi ça sert',
	'Activer',
	'Côté coordination',
	'Côté terrain',
	'Sans réseau',
	'Limites et problèmes fréquents',
] as const

/** Le même plan sur le site anglais, titre pour titre. */
export const PLAN_EN = [
	"What it's for",
	'Turn it on',
	'Coordination side',
	'Field side',
	'Without a network',
	'Limits and common problems',
] as const

export const FEATURE_DIRS = ['securite', 'equipe', 'carte', 'pilotage', 'apres'] as const
