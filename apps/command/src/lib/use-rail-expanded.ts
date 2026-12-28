// IconRail's collapse/expand preference, persisted to localStorage.
// Same pattern as use-theme.ts's toggle; `faufil-rail-expanded` (hyphenated,
// not `navis:railExpanded` as the ticket's own text suggested) to match this
// app's actual existing key convention (`faufil-theme`, `faufil-language`).
//
// The rail used to default to *collapsed* on a first visit (no stored
// value yet), leaving its seven icons unlabeled until the operator happened to
// find the expand toggle. The default now flips to expanded; only an explicit
// prior choice to collapse is honored.

import { useCallback, useEffect, useState } from 'react'

const STORAGE_KEY = 'faufil-rail-expanded'

export function resolveRailExpanded(stored: string | null): boolean {
	return stored !== 'false'
}

function getStoredRailExpanded(): boolean {
	if (typeof window === 'undefined') return true
	return resolveRailExpanded(window.localStorage.getItem(STORAGE_KEY))
}

export function useRailExpanded() {
	const [railExpanded, setRailExpanded] = useState<boolean>(getStoredRailExpanded)

	useEffect(() => {
		window.localStorage.setItem(STORAGE_KEY, String(railExpanded))
	}, [railExpanded])

	const toggleRailExpanded = useCallback(() => {
		setRailExpanded((current) => !current)
	}, [])

	return { railExpanded, toggleRailExpanded }
}
