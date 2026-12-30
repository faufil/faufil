import ModeBreadcrumbs from '@site/src/components/ModeBreadcrumbs'
import type { ReactNode } from 'react'
import { useInBreadcrumbBar } from '../DocRoot/Layout/breadcrumb-bar'

// Le fil d'Ariane vit sur la seconde ligne de la barre du haut (DocRoot/Layout), plus en
// tête de la page. Il suit le mode Cloud ou Auto-hébergement (src/components/ModeBreadcrumbs).
export default function DocBreadcrumbsWrapper(): ReactNode {
	return useInBreadcrumbBar() ? <ModeBreadcrumbs /> : null
}
