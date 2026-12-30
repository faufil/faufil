import Link from '@docusaurus/Link'
import { translate } from '@docusaurus/Translate'
import { useLocation } from '@docusaurus/router'
import clsx from 'clsx'
import {
	Children,
	type KeyboardEvent,
	type ReactElement,
	type ReactNode,
	isValidElement,
	useEffect,
	useMemo,
	useState,
} from 'react'
import '../css/gestures.css'
import DocTroubleMore from './DocTroubleMore'
import { DocDetails, DocGestureIcon } from './GestureCard'
import Icon from './Icon'
import type { Side } from './gesture-entries'
import { usePublishOutline } from './gesture-page'

// Pages par gestes (maquette docs/design-refs/1925-refonte-doc, écrans 10 à 12), produites
// par `src/remark/gestures.ts`. Sans JavaScript, les deux onglets s'affichent l'un sous l'autre,
// chacun sous son titre du plan, et les onglets sont des liens vers ces titres. Une fois la page
// chargée, un seul est visible : celui qui contient l'ancre de l'adresse, sinon « Sur le terrain »
// sur un téléphone et « À la coordination » ailleurs. L'onglet ouvert choisit le sommaire.

type TabProps = { side: Side; anchor: string; children: ReactNode }

const PHONE = '(max-width: 600px)'

function sideLabel(side: Side): string {
	return side === 'coordination'
		? translate({ id: 'faufil.gestures.coordination', message: 'At the coordination desk' })
		: translate({ id: 'faufil.gestures.terrain', message: 'In the field' })
}

/** Ouvre les blocs repliés qui contiennent `element`. */
function openDetails(element: Element): void {
	for (let d = element.closest('details'); d; d = d.parentElement?.closest('details') ?? null) {
		d.open = true
	}
}

/** L'onglet qui contient l'ancre de l'adresse, et l'élément visé. */
function fromHash(hash: string): { side: Side; element: HTMLElement } | undefined {
	const id = decodeURIComponent(hash.slice(1))
	const element = id ? document.getElementById(id) : null
	const panel = element?.closest<HTMLElement>('.doc-gestures__panel')
	const side = panel?.dataset.side as Side | undefined
	return element && side ? { side, element } : undefined
}

/** Un onglet ; son contenu est rendu par `DocGestures`. */
export function DocGestureTab(_props: TabProps): ReactNode {
	return null
}

export function DocGestures({ outline, children }: { outline?: string; children: ReactNode }) {
	const sommaire = useMemo(() => (outline ? JSON.parse(outline) : { tabs: [] }), [outline])
	const publish = usePublishOutline()
	const tabs = Children.toArray(children).filter(isValidElement) as ReactElement<TabProps>[]
	const sides = tabs.map((tab) => tab.props.side)
	const [active, setActive] = useState<Side | null>(null)
	const [target, setTarget] = useState<HTMLElement | null>(null)
	const { hash } = useLocation()
	const sideList = sides.join(' ')

	useEffect(() => {
		const found = fromHash(hash)
		if (found) {
			openDetails(found.element)
			setActive(found.side)
			setTarget(found.element)
			return
		}
		const list = sideList.split(' ') as Side[]
		const phone = window.matchMedia(PHONE).matches && list.includes('terrain')
		setActive((current) => current ?? (phone ? 'terrain' : list[0]))
	}, [hash, sideList])

	useEffect(() => {
		if (active) publish({ outline: sommaire, side: active })
	}, [active, sommaire, publish])

	// Défile une fois l'onglet visible : avant, l'élément visé est encore masqué.
	useEffect(() => {
		if (!target || !active) return
		target.scrollIntoView({ block: 'start' })
		setTarget(null)
	}, [target, active])

	const select = (side: Side, anchor: string) => {
		setActive(side)
		window.history.replaceState(null, '', `#${anchor}`)
	}
	const onKey = (event: KeyboardEvent, side: Side, anchor: string) => {
		if (event.key !== ' ') return
		event.preventDefault()
		select(side, anchor)
	}

	return (
		<div className={clsx('doc-gestures', active && 'doc-gestures--interactive')}>
			<h2 className="doc-gestures__title" id="que-voulez-vous-faire">
				{translate({ id: 'faufil.gestures.title', message: 'What do you want to do?' })}
			</h2>
			<div
				className="doc-gestures__tabs"
				role={active ? 'tablist' : undefined}
				aria-labelledby="que-voulez-vous-faire"
			>
				{tabs.map(({ props }) => (
					<a
						key={props.side}
						id={`onglet-${props.side}`}
						href={`#${props.anchor}`}
						className="doc-gestures__tab"
						role={active ? 'tab' : undefined}
						aria-selected={active ? active === props.side : undefined}
						aria-controls={active ? `gestes-${props.side}` : undefined}
						onClick={(event) => {
							event.preventDefault()
							select(props.side, props.anchor)
						}}
						onKeyDown={(event) => onKey(event, props.side, props.anchor)}
					>
						<Icon name={props.side === 'coordination' ? 'monitor' : 'smartphone'} />
						{sideLabel(props.side)}
					</a>
				))}
			</div>
			{tabs.map(({ props }) => (
				<section
					key={props.side}
					id={`gestes-${props.side}`}
					data-side={props.side}
					className="doc-gestures__panel"
					role={active ? 'tabpanel' : undefined}
					aria-labelledby={active ? `onglet-${props.side}` : undefined}
					hidden={active !== null && active !== props.side}
				>
					{props.children}
				</section>
			))}
		</div>
	)
}

/** La liste des gestes d'un onglet, en tête. */
export function DocGestureList({ children }: { children: ReactNode }): ReactNode {
	return <ul className="doc-gesture-list">{children}</ul>
}

/** Une ligne de la liste : l'icône et le titre du geste, vers sa carte. */
export function DocGestureLink(props: { href: string; icon: string; title: string }): ReactNode {
	return (
		<li>
			<Link to={props.href} className="doc-gesture-list__link">
				<Icon name={props.icon} className="doc-gesture-list__icon" />
				<span>{props.title}</span>
				<Icon name="chevron-right" className="doc-gesture-list__chevron" />
			</Link>
		</li>
	)
}

/** Un intertitre entre les cartes (« Préparer », « Suivre »). */
export function DocGestureGroup({ title }: { title: string }): ReactNode {
	return <p className="doc-gestures__group">{title}</p>
}

/** « En cas de problème » : sans réseau, puis limites, en blocs repliables. */
export function DocTrouble({ id, children }: { id?: string; children: ReactNode }): ReactNode {
	return (
		<section id={id} className="doc-trouble">
			<p className="doc-trouble__title" aria-hidden="true">
				{translate({ id: 'faufil.gestures.trouble', message: 'If something goes wrong' })}
			</p>
			{children}
		</section>
	)
}

export const GESTURE_COMPONENTS = {
	DocGestures,
	DocGestureTab,
	DocGestureList,
	DocGestureLink,
	DocGestureGroup,
	DocGestureIcon,
	DocDetails,
	DocTrouble,
	DocTroubleMore,
}
