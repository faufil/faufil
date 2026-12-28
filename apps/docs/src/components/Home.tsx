import Link from '@docusaurus/Link'
import { translate } from '@docusaurus/Translate'
import { useLocation } from '@docusaurus/router'
import useBaseUrl from '@docusaurus/useBaseUrl'
import Heading from '@theme/Heading'
import type { ComponentProps, ReactNode } from 'react'
import Icon from './Icon'
import { PageTitle } from './PageHeadings'
import { usePageMeta } from './use-page-meta'

// Accueil de la doc (maquette docs/design-refs/1925-refonte-doc, captures 01 et 08).

/** Le titre de chaque page ; celui de l'accueil, sans icône, avec sa phrase dessous. */
export function DocTitle(props: ComponentProps<'h1'>): ReactNode {
	const meta = usePageMeta()
	const isHome = useLocation().pathname === useBaseUrl('/')
	if (!isHome || !meta?.icon) return <PageTitle {...props} />
	return (
		<header className="doc-page-head doc-page-head--home">
			<div className="doc-page-head__text">
				<Heading as="h1" {...props} />
				{meta.description && <p className="doc-page-description">{meta.description}</p>}
			</div>
		</header>
	)
}

/**
 * La grande recherche. Elle ouvre la page de résultats du greffon de recherche, qui lit le même
 * index que la barre du haut : les deux donnent les mêmes résultats.
 */
export function HomeSearch(): ReactNode {
	const action = useBaseUrl('/search')
	const label = translate({ id: 'faufil.home.search', message: 'Search the documentation' })
	return (
		<form className="home-search" action={action} method="get">
			<label className="home-search__field">
				<Icon name="search" />
				<span className="sr-only">{label}</span>
				<input type="search" name="q" placeholder={label} autoComplete="off" />
			</label>
			<button type="submit" className="button button--primary home-search__submit">
				{translate({ id: 'faufil.home.searchSubmit', message: 'Search' })}
			</button>
		</form>
	)
}

/** Les raccourcis sous la recherche. */
export function Shortcuts({ children }: { children: ReactNode }): ReactNode {
	return <div className="home-shortcuts">{children}</div>
}

/** Un raccourci : l'icône de la page visée, sauf si `icon` en donne une autre. */
export function Shortcut(props: { to: string; icon?: string; children: ReactNode }): ReactNode {
	const meta = usePageMeta(useBaseUrl(props.to))
	const icon = props.icon ?? meta?.icon
	return (
		<Link className="home-shortcut" to={props.to}>
			{icon && <Icon name={icon} />}
			{props.children}
		</Link>
	)
}

/** Les deux parcours de « Pour démarrer », côte à côte. */
export function Journeys({ children }: { children: ReactNode }): ReactNode {
	return <div className="home-journeys">{children}</div>
}

type JourneyProps = { icon: string; title: string; to: string; children: ReactNode }

/** Un parcours : son titre mène à Premiers pas, sa liste numérotée aux pages de chaque étape. */
export function Journey({ icon, title, to, children }: JourneyProps): ReactNode {
	return (
		<section className="home-journey">
			<h3 className="home-journey__title">
				<Icon name={icon} />
				<Link to={to}>{title}</Link>
			</h3>
			{children}
		</section>
	)
}
