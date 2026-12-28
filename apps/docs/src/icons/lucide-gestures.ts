import type { IconNode } from './lucide'
import { PAGE_ICONS } from './lucide-pages'
// Icônes des gestes, copiées de Lucide 1.95.0, réunies dans `ICONS` (`lucide.ts`).
export const GESTURE_ICONS: Record<string, IconNode> = {
	...PAGE_ICONS,
	'arrow-left-right': [
		['path', { d: 'M8 3 4 7l4 4' }],
		['path', { d: 'M4 7h16' }],
		['path', { d: 'm16 21 4-4-4-4' }],
		['path', { d: 'M20 17H4' }],
	],
	'circle-check': [
		['circle', { cx: '12', cy: '12', r: '10' }],
		['path', { d: 'm16 9-5.5 5.5L8 12' }],
	],
	list: [
		['path', { d: 'M3 5h.01' }],
		['path', { d: 'M3 12h.01' }],
		['path', { d: 'M3 19h.01' }],
		['path', { d: 'M8 5h13' }],
		['path', { d: 'M8 12h13' }],
		['path', { d: 'M8 19h13' }],
	],
	'list-filter': [
		['path', { d: 'M2 5h20' }],
		['path', { d: 'M6 12h12' }],
		['path', { d: 'M9 19h6' }],
	],
	plus: [
		['path', { d: 'M5 12h14' }],
		['path', { d: 'M12 5v14' }],
	],
	upload: [
		['path', { d: 'M12 3v12' }],
		['path', { d: 'm17 8-5-5-5 5' }],
		['path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }],
	],
	user: [
		['path', { d: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2' }],
		['circle', { cx: '12', cy: '7', r: '4' }],
	],
	'panel-left': [
		['rect', { width: '18', height: '18', x: '3', y: '3', rx: '2' }],
		['path', { d: 'M9 3v18' }],
	],
	'user-plus': [
		['path', { d: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2' }],
		['circle', { cx: '9', cy: '7', r: '4' }],
		['line', { x1: '19', x2: '19', y1: '8', y2: '14' }],
		['line', { x1: '22', x2: '16', y1: '11', y2: '11' }],
	],
}
