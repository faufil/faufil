import { type AnyRoute, createRoute, redirect } from '@tanstack/react-router'

import { ParametresFauxMoyensRoute } from './parametres-faux-moyens-route'
import { ParametresOverviewRoute } from './parametres-overview-route'
import {
	ParametresAutorisationsRoute,
	ParametresInformationsRoute,
	ParametresMembresRoute,
	ParametresMoyensRoute,
	ParametresSecuriteRoute,
	ParametresZoneRoute,
} from './parametres-panel'
import { PoiTypesSection } from './parametres-poi-types-section'
import { type ParametresSection, parametresTo } from './parametres-sections'
import { AssetTypesSection } from './parametres-types-sections'
import { ZoneTypesSection } from './parametres-zone-types-section'

// pre-regroup addresses, sent to the closest new section so old links keep working.
export const LEGACY_PARAMETRES_SECTIONS: Record<string, ParametresSection> = {
	informations: 'general',
	reglages: 'autorisations',
	equipes: 'moyens',
	membres: 'participants',
	modeles: 'types-moyens',
}

// Calques and Imports left for the Calques tab (lots: the POI tab).
const CALQUES_TAB = '/operations/$operationId/calques'

function redirectTo(section: ParametresSection | typeof CALQUES_TAB) {
	const to = section === CALQUES_TAB ? CALQUES_TAB : parametresTo(section)
	return ({ params, search }: { params: unknown; search: unknown }) => {
		throw redirect({ to, params: params as { operationId: string }, search: search as never })
	}
}

// The Paramètres sub-sections are URL segments nested under the
// parametres route; each renders its panel into the layout's Outlet.
export function parametresRoutes<TParent extends AnyRoute>(parent: TParent) {
	const getParentRoute = () => parent
	return [
		// The bare address lands on the overview.
		createRoute({ getParentRoute, path: '/', beforeLoad: redirectTo('vue-ensemble') }),
		createRoute({ getParentRoute, path: 'vue-ensemble', component: ParametresOverviewRoute }),
		createRoute({ getParentRoute, path: 'general', component: ParametresInformationsRoute }),
		createRoute({ getParentRoute, path: 'zone', component: ParametresZoneRoute }),
		createRoute({ getParentRoute, path: 'participants', component: ParametresMembresRoute }),
		createRoute({ getParentRoute, path: 'moyens', component: ParametresMoyensRoute }),
		createRoute({ getParentRoute, path: 'autorisations', component: ParametresAutorisationsRoute }),
		createRoute({ getParentRoute, path: 'securite', component: ParametresSecuriteRoute }),
		createRoute({ getParentRoute, path: 'types-moyens', component: AssetTypesSection }),
		createRoute({ getParentRoute, path: 'types-poi', component: PoiTypesSection }),
		createRoute({ getParentRoute, path: 'types-zones', component: ZoneTypesSection }),
		createRoute({ getParentRoute, path: 'faux-moyens', component: ParametresFauxMoyensRoute }),
		...Object.entries(LEGACY_PARAMETRES_SECTIONS).map(([path, section]) =>
			createRoute({ getParentRoute, path, beforeLoad: redirectTo(section) }),
		),
		...['calques', 'imports'].map((path) =>
			createRoute({ getParentRoute, path, beforeLoad: redirectTo(CALQUES_TAB) }),
		),
	] as const
}
