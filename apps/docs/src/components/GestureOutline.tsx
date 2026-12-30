import Link from '@docusaurus/Link'
import { translate } from '@docusaurus/Translate'
import type { ReactNode } from 'react'
import { type Entry, byGroup } from './gesture-entries'

// Le sommaire fixe à droite d'une page par gestes : les gestes de l'onglet ouvert sous leurs
// groupes, puis « Aide › En cas de problème ». La section en cours porte `aria-current`.

type Props = { entries: Entry[]; current: string | null }

export default function GestureOutline({ entries, current }: Props): ReactNode {
	const title = translate({ id: 'faufil.toc.title', message: 'On this page' })
	return (
		<nav className="doc-gesture-outline" aria-label={title}>
			<strong className="doc-gesture-outline__title">{title}</strong>
			{byGroup(entries).map((group) => (
				<div key={`${group.title}-${group.entries[0].id}`} className="doc-gesture-outline__group">
					{group.title && <p className="doc-gesture-outline__label">{group.title}</p>}
					<ul>
						{group.entries.map((entry) => (
							<li key={entry.id}>
								<Link
									to={`#${entry.id}`}
									className="doc-gesture-outline__link"
									aria-current={entry.id === current ? 'location' : undefined}
								>
									{entry.title}
								</Link>
							</li>
						))}
					</ul>
				</div>
			))}
		</nav>
	)
}
