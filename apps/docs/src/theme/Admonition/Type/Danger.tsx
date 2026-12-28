import Icon from '@site/src/components/Icon'
import type { Props } from '@theme/Admonition/Type/Danger'
import type { ReactNode } from 'react'

// `:::danger` en bandeau rouge d'une ligne, icône à gauche et sans titre, comme l'avertissement
// de la page SOS (maquette docs/design-refs/1925-refonte-doc).
export default function AdmonitionTypeDanger({ children }: Props): ReactNode {
	return (
		<div className="doc-alert doc-alert--danger" role="note">
			<Icon name="triangle-alert" />
			<div className="doc-alert__body">{children}</div>
		</div>
	)
}
