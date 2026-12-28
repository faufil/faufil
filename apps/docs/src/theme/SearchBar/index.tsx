import { translate } from '@docusaurus/Translate'
import SearchBar from '@theme-original/SearchBar'
import { type ReactNode, useEffect, useRef } from 'react'

// Le greffon de recherche écrit « Search » en dur dans l'aria-label du champ : on le
// remplace par le texte traduit, pour qu'un lecteur d'écran l'annonce dans la langue du site.
export default function SearchBarWrapper(props: object): ReactNode {
	const ref = useRef<HTMLDivElement>(null)
	const label = translate({ id: 'theme.SearchBar.label', message: 'Search' })
	useEffect(() => {
		ref.current?.querySelector('input')?.setAttribute('aria-label', label)
	})
	return (
		<div ref={ref} className="navbar__search-wrapper">
			<SearchBar {...props} />
		</div>
	)
}
