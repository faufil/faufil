import { translate } from '@docusaurus/Translate'
import { useLocation } from '@docusaurus/router'
import { type ReactNode, useEffect, useRef, useState } from 'react'

// Les blocs de « En cas de problème » au-delà des six premiers (`src/remark/gesture-outline.ts`),
// repliés derrière « Voir les N autres » une fois la page chargée. Une adresse qui vise l'un
// d'eux les montre. Sans JavaScript, tout reste visible.

type Props = { count: string; children: ReactNode }

export default function DocTroubleMore({ count, children }: Props): ReactNode {
	const [folded, setFolded] = useState(false)
	const [target, setTarget] = useState<HTMLElement | null>(null)
	const [unfolded, setUnfolded] = useState(false)
	const ref = useRef<HTMLDivElement>(null)
	const started = useRef(false)
	const { hash } = useLocation()

	// Replié au chargement, sauf si l'adresse vise un de ces blocs.
	useEffect(() => {
		const name = decodeURIComponent(hash.slice(1))
		const element = name ? document.getElementById(name) : null
		const first = !started.current
		started.current = true
		if (element && ref.current?.contains(element)) {
			setFolded(false)
			setTarget(element)
		} else if (first) setFolded(true)
	}, [hash])

	// Le bloc visé ne se voit qu'une fois les autres montrés.
	useEffect(() => {
		if (!target || folded) return
		target.scrollIntoView({ block: 'start' })
		setTarget(null)
	}, [target, folded])

	// « Voir les N autres » disparaît : le focus passe au premier bloc montré.
	useEffect(() => {
		if (!unfolded || folded) return
		ref.current?.querySelector<HTMLElement>('summary')?.focus()
		setUnfolded(false)
	}, [unfolded, folded])

	return (
		<>
			<div ref={ref} className="doc-trouble__extra" hidden={folded}>
				{children}
			</div>
			{folded && (
				<button
					type="button"
					className="doc-trouble__more"
					onClick={() => {
						setFolded(false)
						setUnfolded(true)
					}}
				>
					{translate({ id: 'faufil.gestures.more', message: 'See the {count} others' }, { count })}
				</button>
			)}
		</>
	)
}
