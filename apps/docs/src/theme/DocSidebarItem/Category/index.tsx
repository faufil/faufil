import { useLocation } from '@docusaurus/router'
import useBaseUrl from '@docusaurus/useBaseUrl'
import Category from '@theme-original/DocSidebarItem/Category'
import type { Props } from '@theme/DocSidebarItem/Category'
import type { ReactNode } from 'react'

// Sur l'accueil, la première rubrique (« Démarrer ») est ouverte. Ailleurs, seule la
// rubrique de la page en cours l'est. La clé remonte la rubrique en quittant
// l'accueil, pour qu'elle reprenne l'état replié.
export default function CategoryWrapper(props: Props): ReactNode {
	const home = useBaseUrl('/')
	const { pathname } = useLocation()
	const isHome = pathname === home || `${pathname}/` === home
	const isFirst = props.level === 1 && props.index === 1
	if (!isFirst) return <Category {...props} />
	return (
		<Category
			key={isHome ? 'accueil' : 'page'}
			{...props}
			item={{ ...props.item, collapsed: isHome ? false : props.item.collapsed }}
		/>
	)
}
