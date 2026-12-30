import { useLocation } from '@docusaurus/router'
import useBrokenLinks from '@docusaurus/useBrokenLinks'
import clsx from 'clsx'
import {
	Children,
	type ReactElement,
	type ReactNode,
	isValidElement,
	useEffect,
	useRef,
	useState,
} from 'react'
import Icon from './Icon'

// Les deux onglets de Premiers pas (captures 05 et 06). Sans JavaScript, les deux parcours
// s'affichent l'un sous l'autre, chacun sous son titre, et les onglets sont des liens vers eux.
// Une fois la page chargée, un seul est visible : celui de l'ancre (`#coordination`), sinon le
// premier.

type TabProps = { id: string; label: string; icon?: string; children: ReactNode }

/** Un onglet ; son contenu est du Markdown ordinaire. */
export function JourneyTab(_props: TabProps): ReactNode {
	return null
}

export function JourneyTabs({ children }: { children: ReactNode }): ReactNode {
	const tabs = Children.toArray(children).filter(isValidElement) as ReactElement<TabProps>[]
	const ids = tabs.map((tab) => tab.props.id).join(' ')
	const { hash } = useLocation()
	const [active, setActive] = useState<string | null>(null)
	const ref = useRef<HTMLDivElement>(null)
	const brokenLinks = useBrokenLinks()
	for (const tab of tabs) brokenLinks.collectAnchor(tab.props.id)

	useEffect(() => {
		const list = ids.split(' ')
		const target = decodeURIComponent(hash.slice(1))
		const fromHash = list.includes(target)
		setActive(fromHash ? target : list[0])
		if (fromHash) ref.current?.scrollIntoView({ block: 'start' })
	}, [hash, ids])

	const select = (id: string) => {
		setActive(id)
		window.history.replaceState(null, '', `#${id}`)
	}

	return (
		<div ref={ref} className={clsx('journey-tabs', active && 'journey-tabs--interactive')}>
			<div className="journey-tabs__list" role={active ? 'tablist' : undefined}>
				{tabs.map(({ props }) => (
					<a
						key={props.id}
						href={`#${props.id}`}
						className="journey-tabs__tab"
						role={active ? 'tab' : undefined}
						aria-selected={active ? active === props.id : undefined}
						aria-controls={active ? props.id : undefined}
						onClick={(event) => {
							event.preventDefault()
							select(props.id)
						}}
					>
						{props.icon && <Icon name={props.icon} />}
						{props.label}
					</a>
				))}
			</div>
			{tabs.map(({ props }) => (
				<section
					key={props.id}
					id={props.id}
					className="journey-tabs__panel"
					role={active ? 'tabpanel' : undefined}
					hidden={active !== null && active !== props.id}
				>
					<h2 className="journey-tabs__title">{props.label}</h2>
					{props.children}
				</section>
			))}
		</div>
	)
}
