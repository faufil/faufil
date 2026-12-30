import type * as Preset from '@docusaurus/preset-classic'
import type { Config } from '@docusaurus/types'
import { themes as prismThemes } from 'prism-react-renderer'
import pageMetaPlugin from './src/plugins/page-meta-plugin'
import pageModel from './src/remark/page-model'
import { shareImage } from './src/share-image'

// Documentation utilisateur de Faufil, bilingue FR/EN, recherche 100 % offline sans
// service cloud tiers. Sortie statique déployée comme le site vitrine (Docker, nginx, k3s).
const config: Config = {
	title: 'Faufil', // suffixe de chaque titre de page (src/share-image.ts)
	tagline: "Savoir où sont les gens, où qu'ils soient.",
	favicon: 'img/favicon.svg',
	headTags: [
		{ tagName: 'link', attributes: { rel: 'icon', href: '/img/favicon.ico', sizes: '48x48' } },
		{ tagName: 'link', attributes: { rel: 'apple-touch-icon', href: '/img/apple-touch-icon.png' } },
	],

	url: 'https://docs.faufil.org',
	baseUrl: '/',

	organizationName: 'faufil',
	projectName: 'faufil-docs',

	onBrokenLinks: 'throw',
	markdown: { hooks: { onBrokenMarkdownLinks: 'throw' } },

	// Lato et Outfit servies par le site via @font-face (src/css/custom.css), sans CDN tiers.

	// FR par défaut, EN en phase : chaque page visible a sa version anglaise
	// (tests/locale-parity.test.ts).
	i18n: {
		defaultLocale: 'fr',
		locales: ['fr', 'en'],
		localeConfigs: {
			fr: { label: 'Français' },
			en: { label: 'English' },
		},
	},

	presets: [
		[
			'classic',
			{
				docs: {
					routeBasePath: '/', // la doc est la racine du site
					sidebarPath: './sidebars.ts',
					// Modèle de page : images, vidéos, encadrés et blocs repliables en Markdown simple.
					beforeDefaultRemarkPlugins: [pageModel],
					// Pas de lien « Modifier cette page » : le dépôt public reçoit des versions, les
					// pages ne s'y modifient pas (CONTRIBUTING.md).
				},
				blog: false,
				theme: {
					customCss: ['./src/css/custom.css', './src/css/page.css', './src/css/sections.css'],
				},
			} satisfies Preset.Options,
		],
	],

	// En-tête de chaque page lisible par le thème ; mode Cloud ou Auto-hébergement avant l'affichage.
	plugins: [pageMetaPlugin, './src/plugins/doc-mode-plugin.ts'],

	// Mesure d'audience de docs.faufil.org : rien ne part ailleurs.
	clientModules: ['./src/audience-client.ts'],

	themes: [
		[
			'@easyops-cn/docusaurus-search-local',
			{
				hashed: true,
				searchBarShortcutHint: false,
				language: ['fr', 'en'],
				indexBlog: false,
				docsRouteBasePath: '/',
				ignoreFiles: [/^ressources\/notes-de-version$/], // en anglais, hors de la recherche
				// Une pastille à côté d'un titre n'entre pas dans le titre indexé.
				ignoreCssSelectors: ['.doc-pastille--unindexed'],
			},
		],
	],

	themeConfig: {
		...shareImage(process.env.DOCUSAURUS_CURRENT_LOCALE),
		colorMode: { respectPrefersColorScheme: true },
		docs: {
			sidebar: { autoCollapseCategories: true },
		},
		// Barre du haut : logo, « Documentation », choix Cloud ou Auto-hébergement, recherche,
		// App Coordination, langue, mode nuit. Fil d'Ariane sur une seconde ligne (DocRoot/Layout).
		navbar: {
			title: 'Documentation',
			logo: {
				alt: 'Faufil',
				src: 'img/faufil-logo.svg',
				srcDark: 'img/faufil-logo-fond-sombre.svg',
			},
			items: [
				{ type: 'custom-docMode', position: 'left' },
				{ type: 'search', position: 'right' },
				{
					href: 'https://faufil.app',
					label: 'Ouvrir Faufil Coordination',
					position: 'right',
					className: 'navbar-open-app',
				},
				{ type: 'localeDropdown', position: 'right' },
			],
		},
		// Pied de page sur une ligne.
		footer: {
			style: 'light',
			links: [
				{ label: 'faufil.org', href: 'https://faufil.org' },
				{ label: 'Installer sur Android', to: '/app-terrain/installation/android' },
				{ label: 'Installer sur iPhone', to: '/app-terrain/installation/ios' },
				{ label: 'Confidentialité', to: '/ressources/securite-confidentialite' },
				{ label: 'Nouveautés', to: '/ressources/nouveautes' },
				{ label: 'Code source', href: 'https://github.com/faufil/faufil' },
			],
		},
		prism: {
			theme: prismThemes.github,
			darkTheme: prismThemes.dracula,
			additionalLanguages: ['bash', 'json', 'yaml', 'docker'],
		},
	} satisfies Preset.ThemeConfig,
}

export default config
