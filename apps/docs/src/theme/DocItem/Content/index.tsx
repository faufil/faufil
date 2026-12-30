import SelfHostedBanner from '@site/src/components/SelfHostedBanner'
import { GestureFrame } from '@site/src/components/gesture-page'
import { usePageMeta } from '@site/src/components/use-page-meta'
import { isSelfHostedPage } from '@site/src/doc-mode'
import Content from '@theme-original/DocItem/Content'
import type { Props } from '@theme/DocItem/Content'
import type { ReactNode } from 'react'

// Le bandeau d'une page d'auto-hébergement, en mode Cloud ; les repères d'une page par gestes.
export default function DocItemContent(props: Props): ReactNode {
	const banner = isSelfHostedPage(usePageMeta()?.pastilles) && <SelfHostedBanner />
	return (
		<GestureFrame>
			{banner}
			<Content {...props} />
		</GestureFrame>
	)
}
