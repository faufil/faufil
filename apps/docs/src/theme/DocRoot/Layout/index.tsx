import BreadcrumbBar from '@site/src/components/BreadcrumbBar'
import Layout from '@theme-original/DocRoot/Layout'
import type { Props } from '@theme/DocRoot/Layout'
import type { ReactNode } from 'react'

// Le fil d'Ariane et les pastilles sur une seconde ligne, au-dessus du menu et de la page.
export default function DocRootLayout(props: Props): ReactNode {
	return (
		<>
			<BreadcrumbBar />
			<Layout {...props} />
		</>
	)
}
