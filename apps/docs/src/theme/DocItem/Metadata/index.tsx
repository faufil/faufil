import { useDoc } from '@docusaurus/plugin-content-docs/client'
import { PageMetadata } from '@docusaurus/theme-common'
import { keywordsOf } from '@site/src/keywords'
import { shareMeta } from '@site/src/share-meta'
import type { ReactNode } from 'react'

// Métadonnées d'une page : celles de Docusaurus, le partage (`share_*`), `motsCles`.

export default function DocItemMetadata(): ReactNode {
	const { metadata, frontMatter, assets } = useDoc()
	const share = shareMeta(frontMatter as Record<string, unknown>, metadata)
	return (
		<PageMetadata
			title={share.title}
			description={share.description}
			keywords={keywordsOf(frontMatter as Record<string, unknown>)}
			image={assets.image ?? frontMatter.image}
		/>
	)
}
