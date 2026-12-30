import Link from '@docusaurus/Link'
import { translate } from '@docusaurus/Translate'
import clsx from 'clsx'
import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import Icon from './Icon'
import { type Entry, byGroup } from './gesture-entries'

// Sur un téléphone, sous la barre du haut : le groupe et la section en cours (« Suivre › Ouvrir
// la fiche d'un Moyen »). Elle paraît quand le premier geste arrive en haut de l'écran. La
// toucher ouvre la liste des sections ; en choisir une referme la liste et y va. Échap referme
// la liste et rend le focus à la barre.

type Props = { entries: Entry[]; current: string | null }

const LIST_ID = 'doc-gesture-bar-list'

export default function GestureBar({ entries, current }: Props): ReactNode {
	const [open, setOpen] = useState(false)
	const button = useRef<HTMLButtonElement>(null)
	const list = useRef<HTMLElement>(null)
	const active = entries.find((e) => e.id === current)

	useEffect(() => {
		if (!active) setOpen(false)
	}, [active])

	useEffect(() => {
		if (!open) return
		const lines = list.current
		const line = lines?.querySelector<HTMLElement>('[aria-current]') ?? lines?.querySelector('a')
		line?.focus()
	}, [open])

	const onKeyDown = (event: KeyboardEvent) => {
		if (event.key !== 'Escape' || !open) return
		event.preventDefault()
		setOpen(false)
		button.current?.focus()
	}

	return (
		<div
			className={clsx('doc-gesture-bar', open && 'doc-gesture-bar--open')}
			hidden={!active}
			onKeyDown={onKeyDown}
		>
			<button
				ref={button}
				type="button"
				className="doc-gesture-bar__button"
				aria-expanded={open}
				aria-controls={LIST_ID}
				onClick={() => setOpen((value) => !value)}
			>
				<span className="doc-gesture-bar__where">
					{active?.group && (
						<span className="doc-gesture-bar__group">
							{active.group}
							<span aria-hidden="true"> ›</span>
						</span>
					)}
					<span className="doc-gesture-bar__title">{active?.title}</span>
				</span>
				<Icon name="chevron-down" className="doc-gesture-bar__chevron" />
			</button>
			<nav
				ref={list}
				id={LIST_ID}
				className="doc-gesture-bar__list"
				hidden={!open}
				aria-label={translate({ id: 'faufil.toc.title', message: 'On this page' })}
			>
				{byGroup(entries).map((group) => (
					<div key={`${group.title}-${group.entries[0].id}`}>
						{group.title && <p className="doc-gesture-outline__label">{group.title}</p>}
						<ul>
							{group.entries.map((entry) => (
								<li key={entry.id}>
									<Link
										to={`#${entry.id}`}
										className="doc-gesture-outline__link"
										aria-current={entry.id === current ? 'location' : undefined}
										onClick={() => setOpen(false)}
									>
										{entry.title}
									</Link>
								</li>
							))}
						</ul>
					</div>
				))}
			</nav>
		</div>
	)
}
