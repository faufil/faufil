// Radix's AlertDialog funnels Cancel, Escape and an overlay click all
// through the same `onOpenChange(false)`, so guarding just the destructive
// action button leaves three other ways to dismiss a dialog mid-mutation.
// Wrapping the caller's `onOpenChange` here blocks all of them at once.
export function guardOpenChangeWhilePending(
	isPending: boolean,
	onOpenChange: (open: boolean) => void,
): (open: boolean) => void {
	return (open) => {
		if (isPending && !open) return
		onOpenChange(open)
	}
}
