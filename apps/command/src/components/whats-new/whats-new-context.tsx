import { type CommandReleaseNote, commandReleaseNotes } from '@faufil/i18n'
import { useLocation } from '@tanstack/react-router'
import {
	type ReactNode,
	type RefObject,
	createContext,
	useCallback,
	useContext,
	useMemo,
	useRef,
	useState,
} from 'react'

import { hasUnseenWhatsNew, markWhatsNewSeen, readSeenWhatsNewWeek } from '@/lib/whats-new'

import { WhatsNewPanel } from './whats-new-panel'

interface WhatsNewValue {
	/** The latest note is new to this browser, and this page may say so. */
	unseen: boolean
	latest: CommandReleaseNote | undefined
	/** Opens the panel and marks the note seen. Focus comes back to `opener` on close. */
	openPanel: (opener: HTMLElement | null) => void
	/** The card's cross: marks the note seen without opening anything. */
	dismiss: () => void
	/** The account menu's button, where focus lands when the opener is gone. */
	accountMenuTriggerRef: RefObject<HTMLButtonElement | null>
}

const WhatsNewContext = createContext<WhatsNewValue | null>(null)

/** Null outside the provider: the account menu then shows no entry. */
export function useWhatsNew(): WhatsNewValue | null {
	return useContext(WhatsNewContext)
}

function safeLocalStorage(): Storage | null {
	try {
		return window.localStorage
	} catch {
		return null
	}
}

// Nothing is announced inside an Operation, where people coordinate, nor in the instance
// administration. The public link lives outside the app shell.
const QUIET_PATHS = ['/operations/', '/instance-admin']

export function WhatsNewProvider({
	accountCreatedAt,
	notes = commandReleaseNotes,
	children,
}: {
	accountCreatedAt: Date | undefined
	notes?: readonly CommandReleaseNote[]
	children: ReactNode
}) {
	const [seenWeek, setSeenWeek] = useState(() => {
		const storage = safeLocalStorage()
		return storage ? readSeenWhatsNewWeek(storage) : null
	})
	const [open, setOpen] = useState(false)
	const openerRef = useRef<HTMLElement | null>(null)
	const accountMenuTriggerRef = useRef<HTMLButtonElement | null>(null)
	const quiet = useLocation({ select: (l) => QUIET_PATHS.some((p) => l.pathname.startsWith(p)) })
	const latest = notes[0]

	const markSeen = useCallback(() => {
		if (!latest) return
		const storage = safeLocalStorage()
		if (storage) markWhatsNewSeen(storage, latest.week)
		setSeenWeek(latest.week)
	}, [latest])

	const openPanel = useCallback(
		(opener: HTMLElement | null) => {
			openerRef.current = opener
			markSeen()
			setOpen(true)
		},
		[markSeen],
	)

	// The card that opened the panel goes away with the note it announced: focus then
	// lands on the account menu, which keeps the way back to the panel.
	const returnFocus = useCallback(() => {
		const opener = openerRef.current
		const target = opener?.isConnected ? opener : accountMenuTriggerRef.current
		target?.focus()
	}, [])

	const unseen =
		!quiet && accountCreatedAt !== undefined && hasUnseenWhatsNew(notes, seenWeek, accountCreatedAt)

	const value = useMemo(
		() => ({ unseen, latest, openPanel, dismiss: markSeen, accountMenuTriggerRef }),
		[unseen, latest, openPanel, markSeen],
	)

	return (
		<WhatsNewContext.Provider value={value}>
			{children}
			<WhatsNewPanel open={open} onOpenChange={setOpen} notes={notes} onReturnFocus={returnFocus} />
		</WhatsNewContext.Provider>
	)
}
