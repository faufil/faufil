import { translate } from '@docusaurus/Translate'
import TOC from '@theme-original/TOC'
import type { Props } from '@theme/TOC'
import type { ReactNode } from 'react'

// « Dans cette page », au-dessus du sommaire de droite. Le CSS le cache sous 1180 px.
export default function TOCWrapper(props: Props): ReactNode {
	return (
		<div className="doc-toc">
			<strong className="doc-toc__title">
				{translate({ id: 'faufil.toc.title', message: 'On this page' })}
			</strong>
			<TOC {...props} />
		</div>
	)
}
