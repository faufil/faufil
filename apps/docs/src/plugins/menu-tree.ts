import sidebars from '../../sidebars'

// Ce que le greffon `faufil-page-meta` lit dans le menu (`sidebars.ts`) : la couleur de
// rubrique et le nom de chaque page, et les rubriques qui ont leur page.

export type SidebarItem = {
	type?: string
	id?: string
	label?: string
	link?: { type?: string; id?: string }
	items?: SidebarItem[]
}

export type LoadedDoc = {
	id: string
	title: string
	permalink: string
	frontMatter: Record<string, unknown>
}

/** Une rubrique du menu : l'adresse de sa page et celles de ses pages, dans l'ordre du menu. */
export type SectionMeta = { permalink: string; pages: string[] }

/** Couleur de l'icône d'en-tête par rubrique du menu (`sidebars.ts`) ; le vert par défaut. */
const SECTION_TONES: Record<string, string> = {
	Sécurité: 'danger',
	"Après l'opération": 'neutral',
	'Votre serveur': 'neutral',
	Administrer: 'neutral',
	Aide: 'neutral',
}

/** La couleur de chaque page, par id ; une page de rubrique prend celle de sa rubrique. */
export function tones(
	items: SidebarItem[] = sidebars.main as SidebarItem[],
	tone = 'primary',
	out = new Map<string, string>(),
) {
	for (const item of items) {
		if (item.type === 'category') {
			const sectionTone = SECTION_TONES[item.label ?? ''] ?? tone
			if (item.link?.id) out.set(item.link.id, sectionTone)
			tones(item.items ?? [], sectionTone, out)
		} else if (item.id) out.set(item.id, tone)
	}
	return out
}

/** Les noms donnés dans le menu, par id de page. */
export function labels(items: SidebarItem[], out = new Map<string, string>()) {
	for (const item of items) {
		if (item.type === 'category') labels(item.items ?? [], out)
		else if (item.id && item.label) out.set(item.id, item.label)
	}
	return out
}

/** Les rubriques du menu qui ont leur page, avec leurs pages. */
export function sectionsOf(docs: LoadedDoc[]): SectionMeta[] {
	const permalink = new Map(docs.map((doc) => [doc.id, doc.permalink]))
	const sections: SectionMeta[] = []
	for (const item of sidebars.main as SidebarItem[]) {
		const page = item.link?.id && permalink.get(item.link.id)
		if (item.type !== 'category' || !page) continue
		const ids = (item.items ?? []).map((child) => child.id ?? child.link?.id ?? '')
		sections.push({ permalink: page, pages: ids.flatMap((id) => permalink.get(id) ?? []) })
	}
	return sections
}
