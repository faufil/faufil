import { createElement } from 'react'
import { ICONS } from '../icons/lucide'

// Une icône Lucide recopiée dans `src/icons/lucide.ts`, sans dépendance. Décorative : le
// texte qui l'accompagne porte le sens.
export default function Icon({ name, className }: { name: string; className?: string }) {
	const node = ICONS[name]
	if (!node) return null
	return (
		<svg
			className={className}
			xmlns="http://www.w3.org/2000/svg"
			width="24"
			height="24"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
			focusable="false"
		>
			{node.map(([tag, attrs], i) => createElement(tag, { key: i, ...attrs }))}
		</svg>
	)
}
