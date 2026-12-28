import { useEffect, useSyncExternalStore } from 'react'

import { unreadDocumentTitle } from '@/pages/operation-workspace/unread-messages-helpers'

// The browser tab names the page: « (2) SOS et solo · Veille du massif ». The page
// sets its own name (PageTitle), the shell around it sets where it is (an Organisation, an
// Operation and its unread count), and AppShell writes the result once. Two slots in one
// store, so neither effect overwrites the other. One writer per slot at a time: a second
// PageTitle (or useTitleContext) mounted inside the first would clear the slot on unmount.
export interface TitleContext {
	name: string
	unread?: number
}

interface TitleState {
	page?: string
	context?: TitleContext
}

let state: TitleState = {}
const listeners = new Set<() => void>()

function update(next: TitleState) {
	state = next
	for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
	listeners.add(listener)
	return () => listeners.delete(listener)
}

export function composeDocumentTitle({ page, context }: TitleState, fallback: string): string {
	const base = [page, context?.name].filter(Boolean).join(' · ') || fallback
	return unreadDocumentTitle(context?.unread ?? 0, base)
}

// The name of the page in view. Cleared on leaving it, unless the next page already set its own.
export function usePageLabel(label: string | undefined) {
	useEffect(() => {
		if (!label) return
		update({ ...state, page: label })
		return () => {
			if (state.page === label) update({ ...state, page: undefined })
		}
	}, [label])
}

export function useTitleContext(name: string | undefined, unread?: number) {
	useEffect(() => {
		if (!name) return
		const context = { name, unread }
		update({ ...state, context })
		return () => {
			if (state.context === context) update({ ...state, context: undefined })
		}
	}, [name, unread])
}

// True when the page in view has its own title: the Operation header then stops being the h1.
export function useHasPageLabel(): boolean {
	return useSyncExternalStore(subscribe, () => state.page !== undefined)
}

export function useDocumentTitleWriter(fallback: string) {
	const current = useSyncExternalStore(subscribe, () => state)
	useEffect(() => {
		document.title = composeDocumentTitle(current, fallback)
	}, [current, fallback])
	// The pages outside the shell (login, invitations) do not write the title: give them the app name.
	useEffect(
		() => () => {
			document.title = fallback
		},
		[fallback],
	)
}
