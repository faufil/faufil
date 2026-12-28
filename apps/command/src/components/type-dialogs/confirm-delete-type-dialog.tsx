import { ConfirmDeleteDialog } from '@/components/confirm-delete-dialog'

/** `onSuccess` of a delete mutation: refresh the list, then close the dialog. */
export function invalidateAndClose(invalidate: () => void, onOpenChange: (open: boolean) => void) {
	return () => {
		invalidate()
		onOpenChange(false)
	}
}

// The delete confirmation of any Type row, Template or Operation copy. The
// caller owns the mutation (its router and invalidation differ), this only wires it.
export function ConfirmDeleteTypeDialog({
	row,
	onOpenChange,
	mutation,
}: {
	row: { id: string; name: string } | null
	onOpenChange: (open: boolean) => void
	mutation: { isPending: boolean; error: unknown; mutate: (input: { id: string }) => void }
}) {
	return (
		<ConfirmDeleteDialog
			open={!!row}
			onOpenChange={onOpenChange}
			name={row?.name ?? ''}
			isPending={mutation.isPending}
			error={mutation.error}
			onConfirm={() => row && mutation.mutate({ id: row.id })}
		/>
	)
}
