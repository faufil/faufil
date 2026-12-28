import clsx from 'clsx'
import type { ComponentProps, ReactNode } from 'react'
import Icon from './Icon'
import { PastilleNotes } from './PastilleBadge'
import Pastilles from './Pastilles'
import { PlainPageTitle, TitleWithPastilles } from './SectionHeadings'
import { usePageMeta } from './use-page-meta'

// En-tête de page : icône de la page, titre, `description`, et sur téléphone les
// pastilles. Hors des pages de la doc (aucun en-tête connu), un titre ordinaire.
export function PageTitle(props: ComponentProps<'h1'>): ReactNode {
	const meta = usePageMeta()
	const pastilles = meta?.pastilles ?? []
	if (!meta?.icon) return <PlainPageTitle pastilles={pastilles} {...props} />
	return (
		<>
			<header className="doc-page-head">
				<span className={clsx('doc-tile', `doc-tile--${meta.tone}`, 'doc-tile--large')}>
					<Icon name={meta.icon} />
				</span>
				<div className="doc-page-head__text">
					<TitleWithPastilles pastilles={pastilles} {...props} />
					{meta.description && <p className="doc-page-description">{meta.description}</p>}
				</div>
			</header>
			<Pastilles className="doc-pastilles--page" />
			<PastilleNotes values={pastilles} />
		</>
	)
}
