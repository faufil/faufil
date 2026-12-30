// Déconfliction des étiquettes (noms) de Moyens sur la carte d'Opération. Les marqueurs sont
// des `<Marker>` DOM, donc MapLibre ne peut pas éviter lui-même les collisions de labels : on
// choisit, en espace écran, une position d'étiquette par marqueur parmi des candidats autour
// de la pastille. Fonctions pures, sans React ni MapLibre : testables sans carte.

export interface LabelAnchor {
	id: string
	/** Position écran (px) du centre de la pastille du marqueur — `map.project([lon, lat])`. */
	x: number
	y: number
	/** Taille de la boîte d'étiquette rendue, en px. */
	width: number
	height: number
	/**
	 * Priorité de placement : la plus haute est servie en premier et garde donc sa place
	 * préférée. Le marqueur survolé/sélectionné passe devant, pour que l'interaction en
	 * cours ne soit jamais celle dont le nom disparaît. Défaut 0.
	 */
	priority?: number
	/** Rayon propre du marqueur, badges compris ; défaut `badgeRadius`. */
	markerRadius?: number
	/** Sans le nom (la valeur de « Mesurer » seule) : essayée quand l'étiquette entière n'a pas de place. */
	compactWidth?: number
}

/** Côté (par rapport à la pastille) où l'étiquette a trouvé sa place. */
export type LabelSide = 'bottom' | 'top' | 'right' | 'left'

export interface LabelPlacement {
	/** Décalage px du *centre* de l'étiquette par rapport au centre de la pastille. */
	dx: number
	dy: number
	side: LabelSide
	compact?: boolean // Placée à `compactWidth` : le nom est masqué
}

export interface LabelLayoutOptions {
	/** Rayon de la pastille du marqueur (px) : les candidats démarrent à l'extérieur. */
	badgeRadius?: number
	/** Espace libre entre la pastille et l'étiquette (px). */
	gap?: number
	/** Marge autour de chaque boîte (px) : deux noms qui se frôlent restent illisibles. */
	padding?: number
	/** Rangées de plus testées en haut et en bas : trois Moyens alignés étagent leurs noms. */
	extraRows?: number
	/**
	 * Boîtes écran fixes à éviter en plus des marqueurs étiquetés : les piles repliées
	 * (badge de compte, cf. `asset-spiderfy.ts`), qui n'ont pas de nom à placer mais qu'une
	 * étiquette voisine ne doit pas masquer pour autant.
	 */
	obstacles?: readonly LabelObstacle[]
}

/** Boîte écran centrée en (x, y) qu'aucune étiquette ne doit recouvrir. */
export interface LabelObstacle {
	x: number
	y: number
	width: number
	height: number
}

/**
 * Position historique de l'étiquette : centrée sous la pastille. Sert de repli tant que la
 * carte n'est pas prête à projeter (aucune collision calculable) — mieux vaut le rendu
 * d'avant la déconfliction qu'un nom manquant.
 */
export function defaultLabelPlacement(
	labelHeight: number,
	options: Pick<LabelLayoutOptions, 'badgeRadius' | 'gap'> = {},
): LabelPlacement {
	const badgeRadius = options.badgeRadius ?? 12
	const gap = options.gap ?? 4
	return { dx: 0, dy: badgeRadius + gap + labelHeight / 2, side: 'bottom' }
}

interface Rect {
	left: number
	right: number
	top: number
	bottom: number
}

function rect(cx: number, cy: number, width: number, height: number, padding: number): Rect {
	return {
		left: cx - width / 2 - padding,
		right: cx + width / 2 + padding,
		top: cy - height / 2 - padding,
		bottom: cy + height / 2 + padding,
	}
}

function overlaps(a: Rect, b: Rect): boolean {
	return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
}

interface Candidate {
	dx: number
	dy: number
	side: LabelSide
}

// Candidats testés dans l'ordre : sous la pastille (position historique, donc celle qui ne
// bouge pas tant qu'il n'y a pas de conflit), puis au-dessus, puis à droite/gauche, puis des
// rangées supplémentaires plus bas / plus haut pour les alignements denses.
function candidatesFor(anchor: LabelAnchor, options: Required<LabelLayoutOptions>): Candidate[] {
	const { gap, extraRows } = options
	const badgeRadius = anchor.markerRadius ?? options.badgeRadius
	const vertical = badgeRadius + gap + anchor.height / 2
	const horizontal = badgeRadius + gap + anchor.width / 2
	const rowStep = anchor.height + gap

	const list: Candidate[] = [
		{ dx: 0, dy: vertical, side: 'bottom' },
		{ dx: 0, dy: -vertical, side: 'top' },
		{ dx: horizontal, dy: 0, side: 'right' },
		{ dx: -horizontal, dy: 0, side: 'left' },
	]
	for (let row = 1; row <= extraRows; row++) {
		list.push({ dx: 0, dy: vertical + row * rowStep, side: 'bottom' })
		list.push({ dx: 0, dy: -(vertical + row * rowStep), side: 'top' })
	}
	return list
}

// Ordre de service : priorité décroissante, puis haut→bas / gauche→droite, puis id. Aucun
// recours à l'ordre d'entrée (qui suit le flux de positions temps réel et changerait à
// chaque mise à jour GPS) : le placement reste stable tant que la géométrie ne bouge pas.
function servingOrder(anchors: readonly LabelAnchor[]): LabelAnchor[] {
	return [...anchors].sort((a, b) => {
		const priority = (b.priority ?? 0) - (a.priority ?? 0)
		if (priority !== 0) return priority
		if (a.y !== b.y) return a.y - b.y
		if (a.x !== b.x) return a.x - b.x
		return a.id < b.id ? -1 : 1
	})
}

/**
 * Place les étiquettes de manière à ce qu'aucune n'en recouvre une autre ni la pastille d'un
 * marqueur voisin. Algorithme glouton « premier candidat libre » : chaque étiquette essaie
 * ses positions dans l'ordre de préférence et prend la première qui ne heurte rien de déjà
 * posé, puis à `compactWidth`. Une étiquette sans place est absente : l'appelant ne la rend
 * pas (le nom reste au survol et dans la liste des Moyens), mieux qu'un empilement illisible.
 */
export function layoutMarkerLabels(
	anchors: readonly LabelAnchor[],
	options: LabelLayoutOptions = {},
): Map<string, LabelPlacement> {
	const resolved: Required<LabelLayoutOptions> = {
		badgeRadius: options.badgeRadius ?? 12,
		gap: options.gap ?? 4,
		padding: options.padding ?? 3,
		extraRows: options.extraRows ?? 2,
		obstacles: options.obstacles ?? [],
	}

	// Les pastilles (badges compris) sont des obstacles fixes : une étiquette ne doit jamais
	// masquer un autre marqueur (elle le rendrait inatteignable au clic autant qu'invisible).
	const radiusOf = (anchor: LabelAnchor) => anchor.markerRadius ?? resolved.badgeRadius
	const badges = anchors.map((anchor) => ({
		id: anchor.id,
		box: rect(anchor.x, anchor.y, 2 * radiusOf(anchor), 2 * radiusOf(anchor), 0),
	}))
	for (const { x, y, width, height } of resolved.obstacles) {
		badges.push({ id: '', box: rect(x, y, width, height, 0) })
	}

	const placements = new Map<string, LabelPlacement>()
	const placedBoxes: Rect[] = []
	// The first free place of `anchor` at `width`, its box with it.
	const place = (anchor: LabelAnchor, width: number) => {
		const sized = { ...anchor, width }
		for (const candidate of candidatesFor(sized, resolved)) {
			const box = rect(
				anchor.x + candidate.dx,
				anchor.y + candidate.dy,
				width,
				anchor.height,
				resolved.padding,
			)
			if (badges.some((badge) => badge.id !== anchor.id && overlaps(box, badge.box))) continue
			if (!placedBoxes.some((placed) => overlaps(box, placed))) return { candidate, box }
		}
		return null
	}
	for (const anchor of servingOrder(anchors)) {
		const whole = place(anchor, anchor.width)
		const found = whole ?? (anchor.compactWidth ? place(anchor, anchor.compactWidth) : null)
		if (!found) continue
		const { dx, dy, side } = found.candidate
		placements.set(anchor.id, whole ? { dx, dy, side } : { dx, dy, side, compact: true })
		placedBoxes.push(found.box)
	}

	return placements
}
