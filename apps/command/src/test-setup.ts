import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// This app's first component tests run in JSDOM, which is missing a
// handful of browser APIs Radix primitives (Popover, DropdownMenu, …) reach for. None
// of these are testing hover/focus/click semantics themselves — they're just enough
// surface for Radix's positioning/focus-scope/pointer-capture code not to throw.
afterEach(cleanup)

// jsdom has no real `window.matchMedia` (https://github.com/jsdom/jsdom/issues/3522).
// `useCompactLayout` reads it; default the stub to `matches: true` (desktop-like) —
// a suite asserting the phone layout overrides `window.matchMedia` locally.
if (typeof window !== 'undefined' && !window.matchMedia) {
	window.matchMedia = (query: string) =>
		({
			matches: true,
			media: query,
			onchange: null,
			addListener: () => {},
			removeListener: () => {},
			addEventListener: () => {},
			removeEventListener: () => {},
			dispatchEvent: () => false,
		}) as unknown as MediaQueryList
}

if (typeof window !== 'undefined' && !window.ResizeObserver) {
	window.ResizeObserver = class {
		observe() {}
		unobserve() {}
		disconnect() {}
	}
}

for (const method of ['hasPointerCapture', 'setPointerCapture', 'releasePointerCapture'] as const) {
	if (!(method in Element.prototype)) {
		// biome-ignore lint/suspicious/noExplicitAny: patching a JSDOM prototype gap, not app code
		;(Element.prototype as any)[method] = () => false
	}
}
if (!Element.prototype.scrollIntoView) {
	Element.prototype.scrollIntoView = () => {}
}
