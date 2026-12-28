import clsx from 'clsx'
import type { ReactNode } from 'react'
import { pastillesAt } from '../pastille-places'
import { PASTILLES } from '../pastilles'
import Icon from './Icon'
import { pastilleLabel } from './PastilleBadge'
import { usePageMeta } from './use-page-meta'

// Pastilles `bar` de la page : près du fil d'Ariane, sous le titre sur téléphone.
export default function Pastilles({ className }: { className: string }): ReactNode {
	const values = pastillesAt(usePageMeta()?.pastilles ?? [], 'bar')
	if (values.length === 0) return null
	return (
		<ul className={clsx('doc-pastilles', className)}>
			{values.map((value) => {
				const pastille = PASTILLES[value]
				return (
					<li key={value} className={`doc-pastille doc-pastille--${pastille.tone}`}>
						<Icon name={pastille.icon} />
						{pastilleLabel(value)}
					</li>
				)
			})}
		</ul>
	)
}
