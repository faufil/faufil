import { useCompactLayout } from '@/lib/use-compact-layout'

import { type PhoneFrame, phoneFrame } from './phone-tabs'

// The classes of the workspace's structural boxes, per layout; the phone ones
// only apply below 768 px. One element tree in both: a change of width remounts nothing.
/** The map layout's row: panel then map on the desktop, over the map on a phone. `relative` and
 * the box's `isolate`: Messages covers the map, overlays included, on a narrow row. */
const ROW = 'relative min-h-0 flex-1'
export const MAP_LAYOUT_CLASS = { desktop: `flex ${ROW}`, phone: ROW }

/** The map's box. `z-0` keeps the map's own overlays under the panel. */
export const MAP_BOX_CLASS = {
	desktop: 'relative isolate min-w-[200px] flex-1',
	phone: 'absolute inset-0 z-0 select-none [-webkit-touch-callout:none]', // Long press
}

// Each tab's root keeps its desktop width (340 px, its border): the frame stretches it instead.
const STRETCH_CHILD = '*:min-h-0 *:w-full! *:flex-1 *:border-r-0'

const FRAME_CLASS: Record<PhoneFrame, string> = {
	sheet: `absolute inset-x-0 bottom-0 z-20 flex flex-col overflow-hidden rounded-t-xl border-t bg-background shadow-lg touch-none transition-[height] duration-200 ease-out **:overscroll-contain data-dragging:transition-none motion-reduce:transition-none ${STRETCH_CHILD}`,
	full: `absolute inset-0 z-20 flex flex-col overflow-hidden bg-background ${STRETCH_CHILD}`,
	none: 'contents',
}

/** The box around a tab's panel: no box at all on the desktop (`contents`). */
export function tabFrameClass(layout: WorkspaceLayout, segment: string | undefined): string {
	return layout === 'phone' ? FRAME_CLASS[phoneFrame(segment)] : 'contents'
}

export type WorkspaceLayout = 'phone' | 'desktop'

export function useWorkspaceLayout(): WorkspaceLayout {
	return useCompactLayout() ? 'phone' : 'desktop'
}
