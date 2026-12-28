// The App PC Messages panel's own layout: three columns (thread list,
// conversation, map) where only the conversation|map boundary is a poignée the
// operator drags. The thread list stays a fixed 280px (the maquette's own
// number); the map has no cap of its own — it's `flex-1` in the DOM, so
// whatever the handle leaves it takes automatically. This module is the pure
// arithmetic behind that handle: clamping a candidate width and persisting the
// operator's choice, kept separate from the DOM listeners (mousemove,
// keyboard, ResizeObserver) that drive it — same split as map-preferences.ts
// (pure load/persist) vs the map component that actually calls it.

export const THREAD_LIST_WIDTH_PX = 280
export const MIN_CONVERSATION_WIDTH_PX = 520
export const MIN_MAP_WIDTH_PX = 300
export const DEFAULT_CONVERSATION_WIDTH_PX = 640
// Icon rail (56px collapsed / 224px expanded, see icon-rail.tsx) plus borders —
// a fixed safety margin rather than measuring the rail live, since the handle
// only needs a reasonable ceiling, not a pixel-exact one: overshooting by a few
// pixels only means the map dips a little under its own floor on a very
// narrow window, never the conversation losing its own guarantee below.
const CHROME_WIDTH_PX = 260

// The conversation's width is bounded on both ends: never under its own
// minimum (the one guarantee this function never breaks), and — room
// permitting — never so wide it would push the map under its floor either.
// On a window too narrow to honor both at once, the conversation's own floor
// wins: a coordinator's screen realistically never gets this narrow, and
// letting the map dip below 300px there is a smaller loss than letting the
// conversation itself become unreadable.
export function clampConversationWidthPx(desiredPx: number, windowWidthPx: number): number {
	const maxPx = Math.max(
		MIN_CONVERSATION_WIDTH_PX,
		windowWidthPx - THREAD_LIST_WIDTH_PX - MIN_MAP_WIDTH_PX - CHROME_WIDTH_PX,
	)
	return Math.min(Math.max(desiredPx, MIN_CONVERSATION_WIDTH_PX), maxPx)
}

// The keyboard step for the separator's arrow-key handling (WAI-ARIA
// separator pattern): a plain, round pixel amount, small enough to feel like a
// nudge rather than a jump.
export const CONVERSATION_WIDTH_KEYBOARD_STEP_PX = 24

const STORAGE_KEY = 'faufil-messages-conversation-width'

type ReadableStorage = Pick<Storage, 'getItem'>
type WritableStorage = Pick<Storage, 'setItem'>

// Per-operator preference (localStorage), not per-Operation — same scoping
// call as use-rail-expanded.ts's own rail choice: how much of the screen an
// operator wants for reading a conversation is about them, not about which
// Opération happens to be open.
export function loadConversationWidthPx(storage: ReadableStorage): number {
	const stored = storage.getItem(STORAGE_KEY)
	if (stored === null) return DEFAULT_CONVERSATION_WIDTH_PX
	const parsed = Number(stored)
	return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_CONVERSATION_WIDTH_PX
}

export function persistConversationWidthPx(storage: WritableStorage, widthPx: number): void {
	storage.setItem(STORAGE_KEY, String(widthPx))
}
