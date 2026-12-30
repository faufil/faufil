import Link from '@docusaurus/Link'
import { translate } from '@docusaurus/Translate'
import { useSidebarBreadcrumbs } from '@docusaurus/plugin-content-docs/client'
import { useLocation } from '@docusaurus/router'
import useBaseUrl from '@docusaurus/useBaseUrl'
import DocBreadcrumbs from '@theme-original/DocBreadcrumbs'
import HomeBreadcrumbItem from '@theme/DocBreadcrumbs/Items/Home'
import type { ReactNode } from 'react'
import { isSelfHostedPage } from '../doc-mode'
import { samePage } from './same-page'
import { usePageMeta } from './use-page-meta'

// Une page de « Votre serveur » ouverte en mode Cloud, où cette rubrique n'est pas dans le
// menu, garde son ancien fil : « Administrer › Héberger son instance › … ».

function Crumb({ to, children }: { to?: string; children: ReactNode }): ReactNode {
	return (
		<li className={to ? 'breadcrumbs__item' : 'breadcrumbs__item breadcrumbs__item--active'}>
			{to ? (
				<Link className="breadcrumbs__link" href={to}>
					<span>{children}</span>
				</Link>
			) : (
				<span className="breadcrumbs__link">{children}</span>
			)}
		</li>
	)
}

function CloudBreadcrumbs({ label }: { label: ReactNode }): ReactNode {
	const { pathname } = useLocation()
	const administer = useBaseUrl('/administrer')
	const guide = useBaseUrl('/auto-hebergement')
	const guideLabel = translate({ id: 'faufil.docMode.guide', message: 'Host your own instance' })
	const onGuide = samePage(guide, pathname)
	const inGuide = !onGuide && pathname.startsWith(`${guide}/`)
	return (
		<nav
			className="theme-doc-breadcrumbs doc-mode-show-cloud"
			aria-label={translate({ id: 'theme.docs.breadcrumbs.navAriaLabel', message: 'Breadcrumbs' })}
		>
			<ul className="breadcrumbs">
				<HomeBreadcrumbItem />
				<Crumb to={administer}>{usePageMeta(administer)?.title}</Crumb>
				{inGuide && <Crumb to={guide}>{guideLabel}</Crumb>}
				<Crumb>{onGuide ? guideLabel : label}</Crumb>
			</ul>
		</nav>
	)
}

/** Le fil d'Ariane de la page, et pour une page de « Votre serveur » celui du mode Cloud. */
export default function ModeBreadcrumbs(): ReactNode {
	const breadcrumbs = useSidebarBreadcrumbs()
	const selfHosted = isSelfHostedPage(usePageMeta()?.pastilles)
	if (!selfHosted || !breadcrumbs?.length) return <DocBreadcrumbs />
	return (
		<>
			<div className="doc-mode-hide-cloud">
				<DocBreadcrumbs />
			</div>
			<CloudBreadcrumbs label={breadcrumbs.at(-1)?.label} />
		</>
	)
}
