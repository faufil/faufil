import { type SidebarItemConfig, page } from './sidebar-items'

// La rubrique « Votre serveur » (`sidebars.ts`), juste après « Démarrer » : le guide
// d'auto-hébergement, puis « Administration d'instance ». Son nom mène à la page `index` du
// guide. En mode Cloud, elle disparaît du menu (src/css/doc-mode.css).
const PAGES = [
	'prerequis',
	'installation',
	'applications',
	'mise-a-jour',
	'administration',
	'sauvegardes',
	'securite',
	'configuration',
	'options',
	'depannage',
]

export const yourServer: SidebarItemConfig = {
	type: 'category',
	label: 'Votre serveur',
	className: 'doc-mode-hide-cloud',
	link: { type: 'doc', id: 'auto-hebergement/index' },
	collapsible: true,
	collapsed: true,
	items: [
		...PAGES.map((name) => page(`auto-hebergement/${name}`)),
		page('app-coordination/administration-instance'),
	],
}
