import { PAGE_COMPONENTS } from '@site/src/components/page-components'
import MDXComponents from '@theme-original/MDXComponents'

// Les composants de MDX, plus ceux des pages de la doc (`page-components.ts`).
export default { ...MDXComponents, ...PAGE_COMPONENTS }
