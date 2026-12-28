import type { ReactNode } from 'react'

/** Blocs de `src/remark` : les blocs repliables des problèmes et questions, en carte. */
export function DocProblems({ children }: { children: ReactNode }): ReactNode {
	return <div className="doc-problems">{children}</div>
}

export { DocProblem } from './DocProblem'

/** `:::cartes` : de petites cartes côte à côte. */
export function DocCards({ children }: { children: ReactNode }): ReactNode {
	return <div className="doc-cards">{children}</div>
}

/** `:::reperes` : une carte en deux colonnes, terme et explication. */
export function DocTerms({ children }: { children: ReactNode }): ReactNode {
	return <div className="doc-terms">{children}</div>
}
