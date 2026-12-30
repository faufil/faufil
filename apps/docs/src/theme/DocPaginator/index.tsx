import { translate } from '@docusaurus/Translate'
import { Pagination, useCloudNeighbours } from '@site/src/components/DocPagination'
import type { Props } from '@theme/DocPaginator'
import type { ReactNode } from 'react'

// Bas de page : pages précédente et suivante en cartes (src/components/DocPagination), puis
// un lien pour signaler une erreur à l'équipe. Quand le mode Cloud saute des pages
// d'auto-hébergement, les deux suites sont dans la page et le CSS montre celle du mode.

const CONTACT = 'hello@faufil.org'

export default function DocPaginator({ previous, next }: Props): ReactNode {
	const cloud = useCloudNeighbours(previous, next)
	return (
		<>
			<Pagination
				previous={previous}
				next={next}
				className={cloud ? 'doc-mode-hide-cloud' : undefined}
			/>
			{cloud && <Pagination {...cloud} className="doc-mode-show-cloud" />}
			<p className="doc-report">
				{translate({ id: 'faufil.report.question', message: 'Found a mistake on this page?' })}{' '}
				<a href={`mailto:${CONTACT}`}>
					{translate({ id: 'faufil.report.link', message: 'Write to the team' })}
				</a>
			</p>
		</>
	)
}
