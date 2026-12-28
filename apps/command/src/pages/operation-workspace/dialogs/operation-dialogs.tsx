import { useMutation } from '@tanstack/react-query'

import { ConfirmDeleteDialog } from '@/components/confirm-delete-dialog'
import { useTRPC } from '@/lib/trpc'

import type { OperationRow } from './rows'

export function DeleteOperationDialog({
	operation,
	open,
	onOpenChange,
	onDeleted,
}: {
	operation: OperationRow
	open: boolean
	onOpenChange: (open: boolean) => void
	onDeleted: () => void
}) {
	const trpc = useTRPC()

	const deleteOperation = useMutation(
		trpc.operation.delete.mutationOptions({
			onSuccess: async () => {
				onOpenChange(false)
				onDeleted()
			},
		}),
	)

	return (
		<ConfirmDeleteDialog
			open={open}
			onOpenChange={onOpenChange}
			name={operation.name}
			isPending={deleteOperation.isPending}
			error={deleteOperation.error}
			onConfirm={() => deleteOperation.mutate({ id: operation.id })}
		/>
	)
}
