import { useCompactLayout } from '@/lib/use-compact-layout'
import { cn } from '@/lib/utils'

// A Dialog on a phone takes the whole screen: its title at the top, its
// content scrolling, its footer (the main button) pinned at the bottom. The phone classes come
// after the caller's, so a caller's width or height doesn't shrink it back. Short confirmations
// are AlertDialogs and stay centred. From 768 px up, the classes are the ones Dialog always had.
const CONTENT =
	'fixed top-1/2 left-1/2 z-50 grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl bg-popover p-4 text-sm text-popover-foreground ring-1 ring-foreground/10 duration-100 outline-none sm:max-w-sm data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95'
const CONTENT_PHONE =
	'top-0 left-0 flex h-dvh max-h-dvh w-full max-w-none translate-x-0 translate-y-0 flex-col overflow-y-auto rounded-none ring-0 sm:max-w-none data-open:zoom-in-100 data-closed:zoom-out-100'

const FOOTER =
	'-mx-4 -mb-4 flex flex-col-reverse gap-2 rounded-b-xl border-t bg-muted/50 p-4 sm:flex-row sm:justify-end'
const FOOTER_PHONE = 'sticky bottom-0 mt-auto rounded-none bg-popover'

export function useDialogContentClassName(className: string | undefined): string {
	const compact = useCompactLayout()
	return cn(CONTENT, className, compact && CONTENT_PHONE)
}

export function useDialogFooterClassName(className: string | undefined): string {
	const compact = useCompactLayout()
	return cn(FOOTER, className, compact && FOOTER_PHONE)
}
