import { translate } from '@docusaurus/Translate'
import { useDoc } from '@docusaurus/plugin-content-docs/client'
import clsx from 'clsx'
import {
	type ReactNode,
	createContext,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useState,
} from 'react'
import '../css/gesture-outline.css'
import GestureBar from './GestureBar'
import GestureOutline from './GestureOutline'
import type { Entry, Outline, Side } from './gesture-entries'

// Une page par gestes et ses repères : le sommaire à droite sur un grand écran, la barre de la
// section en cours sur un téléphone. Le sommaire vient de `src/remark/gestures.ts` (attribut
// `outline` des onglets) ; l'onglet ouvert le choisit. Sans JavaScript, ni l'un ni l'autre :
// la grille des gestes en tête de chaque onglet en tient lieu.

type Published = { outline: Outline; side: Side }
const Publish = createContext<((state: Published) => void) | null>(null)

/** Les onglets donnent leur sommaire et l'onglet ouvert ; hors d'une page par gestes, rien. */
export function usePublishOutline(): (state: Published) => void {
	return useContext(Publish) ?? (() => {})
}

/** Hauteur de la barre de la section en cours, quand elle existe (gesture-outline.css). */
const BAR_HEIGHT = 48
const PHONE = '(max-width: 996px)'

function entriesOf({ outline, side }: Published): Entry[] {
	const tab = outline.tabs.find((t) => t.side === side)
	const out: Entry[] = (tab?.groups ?? []).flatMap((g) =>
		g.items.map((item) => ({ ...item, group: g.title })),
	)
	if (outline.trouble) {
		out.push({
			id: outline.trouble,
			title: translate({ id: 'faufil.gestures.trouble', message: 'If something goes wrong' }),
			group: translate({ id: 'faufil.gestures.help', message: 'Help' }),
		})
	}
	return out
}

/** La ligne sous laquelle un bloc compte comme lu, un peu sous la marge que laisse une ancre (gesture-outline.css). */
function readingLine(): number {
	const navbar = document.querySelector('.navbar')?.getBoundingClientRect().bottom ?? 56
	const bar = window.matchMedia(PHONE).matches ? BAR_HEIGHT : 0
	return Math.max(0, navbar) + bar + 24
}

/** Le bloc d'une ancre : la carte du geste, ou « En cas de problème ». */
const blockOf = (id: string) =>
	document.getElementById(id)?.closest<HTMLElement>('.doc-gesture, .doc-trouble') ?? null

/**
 * L'ancre du dernier bloc dont le haut a passé la ligne de lecture, ou `null` avant le premier.
 * En bas de la page, le dernier bloc à l'écran : « En cas de problème » n'atteint pas la ligne.
 */
function currentOf(ids: string[], blocks: (HTMLElement | null)[], atEnd: boolean): string | null {
	const limit = atEnd ? window.innerHeight : readingLine()
	let found: string | null = null
	blocks.forEach((block, i) => {
		if (block && block.getBoundingClientRect().top <= limit) found = ids[i]
	})
	return found
}

/**
 * La section en cours. Un observateur ne regarde que la ligne de lecture et prévient chaque fois
 * qu'un bloc la franchit, dans un sens ou dans l'autre ; un autre, l'arrivée en bas de la page.
 */
function useCurrentSection(ids: string[]): string | null {
	const [current, setCurrent] = useState<string | null>(null)
	const key = ids.join('\n')
	useEffect(() => {
		const list = key ? key.split('\n') : []
		const blocks = list.map(blockOf)
		let atEnd = false
		const compute = () => setCurrent(currentOf(list, blocks, atEnd))
		const end = new IntersectionObserver(([entry]) => {
			atEnd = entry.isIntersecting
			compute()
		})
		const footer = document.querySelector('footer')
		if (footer) end.observe(footer)
		let line: IntersectionObserver | undefined
		const observe = () => {
			line?.disconnect()
			const top = readingLine()
			const below = Math.max(0, window.innerHeight - top - 1)
			line = new IntersectionObserver(compute, { rootMargin: `-${top}px 0px -${below}px 0px` })
			for (const block of blocks) if (block) line.observe(block)
			compute()
		}
		observe()
		window.addEventListener('resize', observe)
		return () => {
			line?.disconnect()
			end.disconnect()
			window.removeEventListener('resize', observe)
		}
	}, [key])
	return current
}

/** Enveloppe d'une page `gestes: true` : le texte, et ses repères une fois la page chargée. */
export function GesturePage({ children }: { children: ReactNode }): ReactNode {
	const [state, setState] = useState<Published | null>(null)
	const publish = useCallback((next: Published) => setState(next), [])
	const entries = useMemo(() => (state ? entriesOf(state) : []), [state])
	const current = useCurrentSection(entries.map((e) => e.id))
	return (
		<Publish.Provider value={publish}>
			<div className={clsx('doc-gesture-page', state && 'doc-gesture-page--interactive')}>
				<div className="doc-gesture-page__main">
					{state && <GestureBar entries={entries} current={current} />}
					{children}
				</div>
				<div className="doc-gesture-page__aside">
					{state && <GestureOutline entries={entries} current={current} />}
				</div>
			</div>
		</Publish.Provider>
	)
}

/** Autour du contenu d'une page de la doc : `GesturePage` si elle porte `gestes: true`. */
export function GestureFrame({ children }: { children: ReactNode }): ReactNode {
	const gestures = (useDoc().frontMatter as { gestes?: unknown }).gestes === true
	return gestures ? <GesturePage>{children}</GesturePage> : <>{children}</>
}
