import Link from '@docusaurus/Link'
import isInternalUrl from '@docusaurus/isInternalUrl'
import Icon from '@site/src/components/Icon'
import type { Props } from '@theme/DocSidebarItem/Link'
import IconExternalLink from '@theme/Icon/ExternalLink'
import clsx from 'clsx'
import type { ReactNode } from 'react'

// Copie du lien de menu de Docusaurus 3.10, avec l'icône de la page devant son nom
// (`customProps.icon`, posé par sidebars.ts depuis l'en-tête de la page). Les
// fonctions de `@docusaurus/theme-common` y sont réécrites : la doc n'en dépend pas.
const samePath = (a: string | undefined, b: string) =>
	a !== undefined && a.replace(/\/$/, '').toLowerCase() === b.replace(/\/$/, '').toLowerCase()

export default function DocSidebarItemLink({
	item,
	onItemClick,
	activePath,
	level,
	index,
	...props
}: Props): ReactNode {
	const { href, label, className, autoAddBaseUrl } = item
	const icon = (item.customProps as { icon?: string } | undefined)?.icon
	const isActive = samePath(item.href, activePath)
	const isInternalLink = isInternalUrl(href)
	return (
		<li
			className={clsx(
				'theme-doc-sidebar-item-link',
				`theme-doc-sidebar-item-link-level-${level}`,
				'menu__list-item',
				className,
			)}
			key={label}
		>
			<Link
				className={clsx('menu__link', { 'menu__link--active': isActive })}
				autoAddBaseUrl={autoAddBaseUrl}
				aria-current={isActive ? 'page' : undefined}
				to={href}
				{...(isInternalLink && {
					onClick: onItemClick ? () => onItemClick(item) : undefined,
				})}
				{...props}
			>
				{icon && <Icon name={icon} className="menu__icon" />}
				<span className="menu__label">{label}</span>
				{!isInternalLink && <IconExternalLink />}
			</Link>
		</li>
	)
}
