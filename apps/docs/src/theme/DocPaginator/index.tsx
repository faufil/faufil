import Link from '@docusaurus/Link'
import { translate } from '@docusaurus/Translate'
import Icon from '@site/src/components/Icon'
import { usePageMeta } from '@site/src/components/use-page-meta'
import type { Props } from '@theme/DocPaginator'
import clsx from 'clsx'
import type { ReactNode } from 'react'

// Bas de page : pages précédente et suivante en cartes, avec l'icône de chacune, puis
// un lien pour signaler une erreur à l'équipe.

const CONTACT = 'hello@faufil.org'

type NavLink = NonNullable<Props['previous']>

function PageCard({ link, next }: { link: NavLink; next?: boolean }): ReactNode {
	const meta = usePageMeta(link.permalink)
	const label = next
		? translate({ id: 'faufil.paginator.next', message: 'Next page' })
		: translate({ id: 'faufil.paginator.previous', message: 'Previous page' })
	return (
		<Link to={link.permalink} className={clsx('doc-page-card', next && 'doc-page-card--next')}>
			{meta?.icon && (
				<span className={clsx('doc-tile', `doc-tile--${meta.tone}`)}>
					<Icon name={meta.icon} />
				</span>
			)}
			<span className="doc-page-card__text">
				<span className="doc-page-card__label">{label}</span>
				<strong className="doc-page-card__title">{link.title}</strong>
			</span>
		</Link>
	)
}

export default function DocPaginator({ previous, next }: Props): ReactNode {
	return (
		<>
			<nav
				className="doc-pagination"
				aria-label={translate({ id: 'theme.docs.paginator.navAriaLabel', message: 'Docs pages' })}
			>
				{previous ? <PageCard link={previous} /> : <span />}
				{next && <PageCard link={next} next />}
			</nav>
			<p className="doc-report">
				{translate({ id: 'faufil.report.question', message: 'Found a mistake on this page?' })}{' '}
				<a href={`mailto:${CONTACT}`}>
					{translate({ id: 'faufil.report.link', message: 'Write to the team' })}
				</a>
			</p>
		</>
	)
}
