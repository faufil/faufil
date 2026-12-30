// The teardrop's own contour (a Tailwind `ring` doesn't follow its outline): black for a Moyen
// ticked in « Zone d'accès », then selection, then hover, else a thin white edge.
export function teardropOutline(selected: boolean, hovered?: boolean, ringed = false) {
	const stroke = ringed ? 'black' : selected ? 'var(--ring)' : hovered ? 'var(--primary)' : 'white'
	return { stroke, strokeWidth: selected || hovered || ringed ? 2.5 : 1.5 }
}
