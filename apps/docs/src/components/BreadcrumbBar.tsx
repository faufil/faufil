import DocBreadcrumbs from '@theme/DocBreadcrumbs'
import type { ReactNode } from 'react'
import { BreadcrumbBarContext } from '../theme/DocRoot/Layout/breadcrumb-bar'
import Pastilles from './Pastilles'

// Seconde ligne de la barre du haut : le fil d'Ariane, sur toute la largeur, et les pastilles
// de la page à droite. Le CSS la cache sur l'accueil.
export default function BreadcrumbBar(): ReactNode {
	return (
		<div className="breadcrumb-bar">
			<BreadcrumbBarContext.Provider value={true}>
				<DocBreadcrumbs />
			</BreadcrumbBarContext.Provider>
			<Pastilles className="doc-pastilles--bar" />
		</div>
	)
}
