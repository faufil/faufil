// Toggles the `.dark` class already consumed by the light/dark CSS variables in
// src/index.css (shadcn-scaffolded) — no brand color decision here, just
// wiring the token infrastructure that already exists. No system-preference
// detection: a plain manual toggle, persisted to localStorage.

import { useCallback, useEffect, useState } from 'react'

export type Theme = 'light' | 'dark'

const STORAGE_KEY = 'faufil-theme'

function getStoredTheme(): Theme {
	if (typeof window === 'undefined') return 'light'
	return window.localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light'
}

// Before the first render, so the page never paints light then fades to dark.
export function applyStoredTheme() {
	document.documentElement.classList.toggle('dark', getStoredTheme() === 'dark')
}

export function useTheme() {
	const [theme, setTheme] = useState<Theme>(getStoredTheme)

	useEffect(() => {
		document.documentElement.classList.toggle('dark', theme === 'dark')
		window.localStorage.setItem(STORAGE_KEY, theme)
	}, [theme])

	const toggleTheme = useCallback(() => {
		setTheme((current) => (current === 'dark' ? 'light' : 'dark'))
	}, [])

	return { theme, toggleTheme }
}
