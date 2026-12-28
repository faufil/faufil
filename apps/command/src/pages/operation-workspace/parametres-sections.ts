import {
	Bot,
	Info,
	LayoutDashboard,
	type LucideIcon,
	MapPin,
	Pentagon,
	Scan,
	Shapes,
	Siren,
	Smartphone,
	Truck,
	UserPlus,
} from 'lucide-react'

// Every sub-section of the Operation settings, in menu order. Each one is
// its own URL segment.
export const PARAMETRES_SECTIONS = [
	'vue-ensemble',
	'general',
	'zone',
	'participants',
	'moyens',
	'autorisations',
	'securite',
	'types-moyens',
	'types-poi',
	'types-zones',
	'faux-moyens',
] as const

export type ParametresSection = (typeof PARAMETRES_SECTIONS)[number]

// The `to` literal keeps `navigate` typed.
export function parametresTo(section: ParametresSection) {
	return `/operations/$operationId/parametres/${section}` as const
}

export const PARAMETRES_ICONS: Record<ParametresSection, LucideIcon> = {
	'vue-ensemble': LayoutDashboard,
	general: Info,
	zone: Scan,
	participants: UserPlus,
	moyens: Truck,
	autorisations: Smartphone,
	securite: Siren,
	'types-moyens': Shapes,
	'types-poi': MapPin,
	'types-zones': Pentagon,
	'faux-moyens': Bot,
}

type Group = 'operation' | 'people' | 'field' | 'types' | 'exercise'

export const PARAMETRES_GROUPS: { id: Group | null; sections: ParametresSection[] }[] = [
	{ id: null, sections: ['vue-ensemble'] },
	{ id: 'operation', sections: ['general', 'zone'] },
	{ id: 'people', sections: ['participants', 'moyens'] },
	{ id: 'field', sections: ['autorisations', 'securite'] },
	{ id: 'types', sections: ['types-moyens', 'types-poi', 'types-zones'] },
	{ id: 'exercise', sections: ['faux-moyens'] },
]
