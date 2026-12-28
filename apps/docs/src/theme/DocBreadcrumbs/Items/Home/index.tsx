import Link from '@docusaurus/Link'
import useBaseUrl from '@docusaurus/useBaseUrl'
import type { ReactNode } from 'react'

// Le fil d'Ariane commence par « Documentation », comme la barre du haut.
export default function HomeBreadcrumbItem(): ReactNode {
	return (
		<li className="breadcrumbs__item">
			<Link className="breadcrumbs__link" href={useBaseUrl('/')}>
				Documentation
			</Link>
		</li>
	)
}
