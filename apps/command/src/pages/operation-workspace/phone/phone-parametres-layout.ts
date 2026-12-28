// The structural boxes' classes per layout, as in phone-layout.ts.
import { useWorkspaceLayout } from './phone-layout'

/**
 * Paramètres' two boxes. On the desktop: the sub-nav beside the section. On a phone:
 * no sub-nav, the header pinned on top, the section below, edge to edge.
 */
export const PARAMETRES_LAYOUT_CLASS = {
	desktop: {
		root: 'flex min-h-0 min-w-0 flex-1',
		content: 'flex min-h-0 min-w-0 flex-1 flex-col gap-5 overflow-y-auto bg-background p-4 md:p-7',
	},
	phone: {
		root: 'flex min-h-0 min-w-0 flex-1 flex-col',
		content: 'flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-y-auto bg-background px-4 pb-6',
	},
}

/** A section whose columns go one under the other on a phone: Autorisations' phone preview. */
const SECTION_CLASS = {
	autorisations: { desktop: 'flex flex-wrap items-start gap-8', phone: 'flex flex-col gap-6' },
}

export function useSectionBoxClass(section: keyof typeof SECTION_CLASS): string {
	return SECTION_CLASS[section][useWorkspaceLayout()]
}
