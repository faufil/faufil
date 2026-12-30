import { useSyncExternalStore } from 'react'
import { DOC_MODE_ATTRIBUTE, DOC_MODE_KEY, type DocMode, isDocMode } from '../doc-mode'

// Le mode de la documentation dans le navigateur : l'attribut de `<html>` posé par le script
// de `<head>` (src/doc-mode.ts) fait foi. Le changer garde la page et la place dans la page.

const CHANGE = 'faufil-doc-mode-change'

function readMode(): DocMode | undefined {
	const value = document.documentElement.getAttribute(DOC_MODE_ATTRIBUTE)
	return isDocMode(value) ? value : undefined
}

/** Ce qui est en haut de l'écran, sous la barre du haut, et sa position. */
function topOfScreen(): { element: Element; top: number } | undefined {
	if (window.scrollY === 0) return undefined
	const below = document.querySelector('.navbar')?.getBoundingClientRect().bottom ?? 0
	const blocks = document.querySelectorAll('main h1, main h2, main h3, main p, main li, main pre')
	for (const element of Array.from(blocks)) {
		const box = element.getBoundingClientRect()
		if (box.height > 0 && box.bottom > below) return { element, top: box.top }
	}
	return undefined
}

/** Change de mode, sans changer de page ni de place dans la page, et garde le choix. */
export function setDocMode(mode: DocMode): void {
	const anchor = topOfScreen()
	document.documentElement.setAttribute(DOC_MODE_ATTRIBUTE, mode)
	if (anchor) window.scrollBy(0, anchor.element.getBoundingClientRect().top - anchor.top)
	try {
		localStorage.setItem(DOC_MODE_KEY, mode)
	} catch {
		// Stockage refusé : le choix vaut pour la page ouverte.
	}
	window.dispatchEvent(new Event(CHANGE))
}

function subscribe(onChange: () => void): () => void {
	window.addEventListener(CHANGE, onChange)
	return () => window.removeEventListener(CHANGE, onChange)
}

/** Le mode en cours ; `undefined` pendant la construction et l'hydratation. */
export function useDocMode(): DocMode | undefined {
	return useSyncExternalStore(subscribe, readMode, () => undefined)
}
