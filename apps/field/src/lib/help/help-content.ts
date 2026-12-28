import type { ThemeColors } from '../../theme'
import generated from './help-pages.json'

// The help the App Terrain carries, readable offline from the first
// launch. Written once in apps/docs; apps/docs/scripts/field-help.mjs turns the `app: true`
// pages into help-pages.json (never edit it by hand).

export interface HelpSpan {
	text: string
	bold?: boolean
	// A page outside the app: opened in the browser.
	href?: string
	// An embedded page: opened in the app.
	page?: string
}

export type HelpBlock =
	| { type: 'p'; spans: HelpSpan[] }
	| { type: 'h'; spans: HelpSpan[] }
	| { type: 'ul'; items: HelpBlock[][] }
	| { type: 'ol'; items: HelpBlock[][] }
	| { type: 'note'; tone: 'info' | 'warning' | 'danger'; title?: string; blocks: HelpBlock[] }

export type HelpSectionKind = 'purpose' | 'field' | 'offline' | 'limits'

export interface HelpSection {
	title: string
	kind?: HelpSectionKind
	blocks: HelpBlock[]
}

export type HelpRubric = 'securite' | 'carte' | 'equipe' | 'pilotage' | 'apres' | 'demarrer'

export interface HelpPageContent {
	id: string
	rubric: HelpRubric
	order: number
	title: string
	label: string
	description: string
	icon: string
	intro: HelpBlock[]
	sections: HelpSection[]
	related: string[]
}

export type HelpLanguage = 'fr' | 'en'

// Through `unknown`: the JSON is inferred with plain strings where the types name unions.
const CONTENT = generated as unknown as Record<HelpLanguage, HelpPageContent[]>

export function helpLanguage(language: string): HelpLanguage {
	return language.startsWith('en') ? 'en' : 'fr'
}

export function helpPages(language: HelpLanguage): HelpPageContent[] {
	return CONTENT[language]
}

export function helpPage(language: HelpLanguage, id: string): HelpPageContent | undefined {
	return CONTENT[language].find((page) => page.id === id)
}

export const TROUBLESHOOTING_PAGE = 'app-terrain/depannage'

// From the login screen, with no account yet, « Démarrer » comes first.
const MORE_ORDER: HelpRubric[] = ['securite', 'carte', 'equipe', 'pilotage', 'apres', 'demarrer']
const LOGIN_ORDER: HelpRubric[] = ['demarrer', 'securite', 'carte', 'equipe', 'pilotage', 'apres']

export type HelpOrigin = 'more' | 'login'

export function rubricOrder(origin: HelpOrigin): HelpRubric[] {
	return origin === 'login' ? LOGIN_ORDER : MORE_ORDER
}

/** Pages in the order the home screen lists them, for the search to follow it too. */
export function orderedPages(language: HelpLanguage, origin: HelpOrigin): HelpPageContent[] {
	const pages = helpPages(language)
	return rubricOrder(origin).flatMap((rubric) => pages.filter((page) => page.rubric === rubric))
}

// One color per rubric, from the design tokens: the icon square's surface and its ink.
export const RUBRIC_TONES: Record<
	HelpRubric,
	{ surface: keyof ThemeColors; ink: keyof ThemeColors }
> = {
	securite: { surface: 'dangerSurface', ink: 'dangerText' },
	carte: { surface: 'infoSurface', ink: 'infoText' },
	equipe: { surface: 'primarySurface', ink: 'primaryStrong' },
	pilotage: { surface: 'warningSurface', ink: 'warningStrong' },
	apres: { surface: 'muted', ink: 'neutralStrong' },
	demarrer: { surface: 'primarySurface', ink: 'primaryStrong' },
}

/** The plain text of a block and everything inside it, one string per paragraph. */
export function blockTexts(block: HelpBlock): string[] {
	if (block.type === 'p' || block.type === 'h') {
		return [block.spans.map((span) => span.text).join('')]
	}
	if (block.type === 'note')
		return [...(block.title ? [block.title] : []), ...block.blocks.flatMap(blockTexts)]
	return block.items.flatMap((item) => item.flatMap(blockTexts))
}
