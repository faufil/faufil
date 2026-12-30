import type { IconNode } from './lucide'
import { WHATS_NEW_ICONS } from './lucide-whats-new'
// Icônes de Pilotage, copiées de Lucide 1.95.0, réunies dans `ICONS` par `lucide-pages.ts`.
export const PILOTAGE_ICONS: Record<string, IconNode> = {
	...WHATS_NEW_ICONS,
	'check-check': [
		['path', { d: 'M18 6 7 17l-5-5' }],
		['path', { d: 'm22 10-7.5 7.5L13 16' }],
	],
	paperclip: [
		[
			'path',
			{
				d: 'm16 6-8.414 8.586a2 2 0 0 0 2.829 2.829l8.414-8.586a4 4 0 1 0-5.657-5.657l-8.379 8.551a6 6 0 1 0 8.485 8.485l8.379-8.551',
			},
		],
	],
	reply: [
		['path', { d: 'M20 18v-2a4 4 0 0 0-4-4H4' }],
		['path', { d: 'm9 17-5-5 5-5' }],
	],
	'route-off': [
		['circle', { cx: '6', cy: '19', r: '3' }],
		['path', { d: 'M9 19h8.5c.4 0 .9-.1 1.3-.2' }],
		['path', { d: 'M5.2 5.2A3.5 3.53 0 0 0 6.5 12H12' }],
		['path', { d: 'm2 2 20 20' }],
		['path', { d: 'M21 15.3a3.5 3.5 0 0 0-3.3-3.3' }],
		['path', { d: 'M15 5h-4.3' }],
		['circle', { cx: '18', cy: '5', r: '3' }],
	],
}
