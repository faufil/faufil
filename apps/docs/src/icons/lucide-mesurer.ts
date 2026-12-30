import type { IconNode } from './lucide'
import { MEASURE_MENU_ICONS } from './lucide-mesurer-menus'

// Icônes de la page Mesurer, copiées de Lucide 1.95.0, réunies dans `ICONS` (`lucide.ts`)
// par `lucide-pages.ts`.
export const MEASURE_ICONS: Record<string, IconNode> = {
	...MEASURE_MENU_ICONS,
	table: [
		['path', { d: 'M12 3v18' }],
		['rect', { width: '18', height: '18', x: '3', y: '3', rx: '2' }],
		['path', { d: 'M3 9h18' }],
		['path', { d: 'M3 15h18' }],
	],
}
