import DocBreadcrumbs from '@theme-original/DocBreadcrumbs'
import type { ReactNode } from 'react'
import { useInBreadcrumbBar } from '../DocRoot/Layout/breadcrumb-bar'

// Le fil d'Ariane vit sur la seconde ligne de la barre du haut (DocRoot/Layout), plus en
// tête de la page.
export default function DocBreadcrumbsWrapper(): ReactNode {
	return useInBreadcrumbBar() ? <DocBreadcrumbs /> : null
}
