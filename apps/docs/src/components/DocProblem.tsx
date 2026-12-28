import { useLocation } from '@docusaurus/router'
import useBrokenLinks from '@docusaurus/useBrokenLinks'
import { type ReactNode, useEffect, useRef } from 'react'
import Icon from './Icon'
import { PastilleBadge, pastilleLabel, pastilleSeparator } from './PastilleBadge'

// Bloc repliable des problèmes et questions, posé par `src/remark/problems.ts`.

type ProblemProps = {
	summary: string
	id: string
	open?: boolean
	/** Pastille à côté du titre, et l'ancre d'avant le raccourcissement du titre. */
	pastille?: string
	alias?: string
	children?: ReactNode
}

/** Un bloc repliable. Un lien vers son ancre l'ouvre, et la vérification des liens la connaît. */
export function DocProblem(props: ProblemProps): ReactNode {
	const { summary, id, open, pastille, alias, children } = props
	const ref = useRef<HTMLDetailsElement>(null)
	const brokenLinks = useBrokenLinks()
	brokenLinks.collectAnchor(id)
	if (alias) brokenLinks.collectAnchor(alias)
	const { hash } = useLocation()
	useEffect(() => {
		const target = decodeURIComponent(hash)
		if ((target !== `#${id}` && target !== `#${alias}`) || !ref.current) return
		ref.current.open = true
		ref.current.scrollIntoView()
	}, [hash, id, alias])
	return (
		<details ref={ref} id={id} className="doc-problem" open={open}>
			<summary>
				{alias && <span id={alias} />}
				<Icon name="chevron-right" className="doc-problem__chevron" />
				{pastille ? (
					<span className="doc-problem__title">
						<span className="sr-only">
							{pastilleLabel(pastille)}
							{pastilleSeparator()}
						</span>
						<span>{summary}</span>
						<PastilleBadge value={pastille} className="doc-pastille--unindexed" hidden />
					</span>
				) : (
					summary
				)}
			</summary>
			<div className="doc-problem__body">{children}</div>
		</details>
	)
}
