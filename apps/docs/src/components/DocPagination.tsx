import Link from '@docusaurus/Link'
import { translate } from '@docusaurus/Translate'
import type { PropSidebarItem } from '@docusaurus/plugin-content-docs'
import { useDocsSidebar } from '@docusaurus/plugin-content-docs/client'
import { useLocation } from '@docusaurus/router'
import type { Props } from '@theme/DocPaginator'
import clsx from 'clsx'
import type { ReactNode } from 'react'
import { cloudNeighbours, isSelfHostedPage } from '../doc-mode'
import Icon from './Icon'
import { samePage } from './same-page'
import { metaOf, usePageMeta, usePagesMeta } from './use-page-meta'

// Pages précédente et suivante en cartes, avec l'icône de chacune (src/theme/DocPaginator).
// En mode Cloud, elles sautent les pages réservées à l'auto-hébergement ; en mode
// Auto-hébergement, elles suivent le menu affiché.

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

/** Le menu à plat, dans l'ordre : chaque page, et chaque rubrique qui a la sienne. */
function flatten(items: PropSidebarItem[]): NavLink[] {
	return items.flatMap((item): NavLink[] => {
		if (item.type === 'link') return [{ permalink: item.href, title: item.label }]
		if (item.type !== 'category') return []
		const own = item.href ? [{ permalink: item.href, title: item.label }] : []
		return [...own, ...flatten(item.items)]
	})
}

/** Les pages précédente et suivante en mode Cloud, quand elles diffèrent de celles du menu. */
export function useCloudNeighbours(previous?: NavLink, next?: NavLink) {
	const items = useDocsSidebar()?.items ?? []
	const pages = usePagesMeta()
	const { pathname } = useLocation()
	const cloud = cloudNeighbours(
		flatten(items),
		(link) => samePage(link.permalink, pathname),
		(link) => isSelfHostedPage(metaOf(pages, link.permalink)?.pastilles),
	)
	const same = (a?: NavLink, b?: NavLink) => a?.permalink === b?.permalink
	return cloud && !(same(cloud.previous, previous) && same(cloud.next, next)) ? cloud : undefined
}

export function Pagination(props: {
	previous?: NavLink
	next?: NavLink
	className?: string
}): ReactNode {
	return (
		<nav
			className={clsx('doc-pagination', props.className)}
			aria-label={translate({ id: 'theme.docs.paginator.navAriaLabel', message: 'Docs pages' })}
		>
			{props.previous ? <PageCard link={props.previous} /> : <span />}
			{props.next && <PageCard link={props.next} next />}
		</nav>
	)
}
