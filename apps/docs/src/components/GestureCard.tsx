import { translate } from '@docusaurus/Translate'
import type { ReactNode } from 'react'
import Icon from './Icon'

// Les pièces d'une carte de geste posées par `src/remark/gesture-card.ts`.

/** L'icône d'une carte, devant son titre, dans un carré vert clair. */
export function DocGestureIcon({ name }: { name: string }): ReactNode {
	return (
		<span className="doc-tile doc-gesture__icon">
			<Icon name={name} />
		</span>
	)
}

/**
 * « Plus de détails », replié, et sous le libellé les titres qu'il contient (`topics`, en JSON).
 * Une ancre qui vise son contenu l'ouvre (`DocGestures`).
 */
export function DocDetails(props: { topics?: string; children: ReactNode }): ReactNode {
	const topics: string[] = props.topics ? JSON.parse(props.topics) : []
	return (
		<details className="doc-details">
			<summary>
				<Icon name="chevron-right" className="doc-details__chevron" />
				<span className="doc-details__label">
					{translate({ id: 'faufil.gestures.details', message: 'More details' })}
					{topics.length > 0 && <span className="doc-details__topics">{topics.join(', ')}</span>}
				</span>
			</summary>
			<div className="doc-details__body">{props.children}</div>
		</details>
	)
}
