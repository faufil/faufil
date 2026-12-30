import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

// On a phone, the map's right-click menus (opened by a long press) rise from
// the bottom of the screen, under the thumb, with the same entries as on the desktop. Each entry
// is a full-width row a finger can hit; a separator runs the panel's width. A long list scrolls inside the panel. It sits in <body>:
// the map's box is its own stacking layer, under the sheet and the tab bar.
export function PhoneMapMenu({
	testId,
	summary,
	children,
}: {
	testId: string
	summary?: ReactNode
	children: ReactNode
}) {
	return createPortal(
		// biome-ignore lint/a11y/useKeyWithClickEvents: only keeps the click from the window listener that closes the menus; the buttons inside are the controls
		<div
			data-testid={testId}
			data-phone-menu
			className="fixed inset-x-0 bottom-0 z-50 flex max-h-[70dvh] flex-col rounded-t-xl bg-popover pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-base text-popover-foreground shadow-lg ring-1 ring-foreground/10"
			onClick={(event) => event.stopPropagation()}
		>
			<span
				aria-hidden="true"
				className="mx-auto mb-1 h-1.5 w-10 shrink-0 rounded-full bg-muted-foreground/40"
			/>
			{summary && <div className="shrink-0 border-b px-4 pt-1 pb-3">{summary}</div>}
			<div className="flex min-h-0 flex-col overflow-y-auto px-2 pt-1 *:min-h-11 *:px-3 *:py-2.5 [&>hr]:-mx-2 [&>hr]:my-1 [&>hr]:min-h-0 [&>hr]:p-0">
				{children}
			</div>
		</div>,
		document.body,
	)
}
