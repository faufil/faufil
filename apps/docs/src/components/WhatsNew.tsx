import type { ReactNode } from 'react'
import Icon from './Icon'
import '../css/whats-new.css'

// Une version de la page Nouveautés (maquette 07-doc) : son numéro ou sa semaine à gauche, ses
// lignes à droite, chacune avec son icône. Une correction (`wrench`) a une pastille grise.

const FIX_ICON = 'wrench'

export function WhatsNewRelease({
	title,
	date,
	children,
}: { title: string; date?: string; children: ReactNode }): ReactNode {
	return (
		<section className="whats-new-release">
			<div className="whats-new-release__when">
				<h3 className="whats-new-release__title">{title}</h3>
				{date && <p className="whats-new-release__date">{date}</p>}
			</div>
			<ul className="whats-new-release__lines">{children}</ul>
		</section>
	)
}

export function WhatsNewLine({ icon, children }: { icon: string; children: ReactNode }): ReactNode {
	return (
		<li className="whats-new-line">
			<span
				className={`whats-new-line__icon${icon === FIX_ICON ? ' whats-new-line__icon--fix' : ''}`}
			>
				<Icon name={icon} />
			</span>
			<span>{children}</span>
		</li>
	)
}
