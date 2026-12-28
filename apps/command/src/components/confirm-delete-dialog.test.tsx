import { fireEvent, render, screen } from '@testing-library/react'
import { TRPCClientError } from '@trpc/client'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { ConfirmDeleteDialog } from './confirm-delete-dialog'

function trpcError(code: string) {
	return new TRPCClientError('failed', {
		result: { error: { code: -32600, message: 'failed', data: { code } } } as never,
	})
}

// Mirrors how every real call site wires this dialog to a mutation: `open`
// only ever flips to `false` from a caller's own `onSuccess`, never from the
// dialog itself, so a failure that never reaches `onSuccess` must leave `open`
// (and therefore the dialog) untouched.
function DeleteHarness({ confirm }: { confirm: () => Promise<void> }) {
	const [open, setOpen] = useState(true)
	const [isPending, setIsPending] = useState(false)
	const [error, setError] = useState<unknown>(null)

	async function handleConfirm() {
		setIsPending(true)
		setError(null)
		try {
			await confirm()
			setOpen(false)
		} catch (caught) {
			setError(caught)
		} finally {
			setIsPending(false)
		}
	}

	return (
		<ConfirmDeleteDialog
			open={open}
			onOpenChange={setOpen}
			name="Alpha 1"
			isPending={isPending}
			error={error}
			onConfirm={handleConfirm}
		/>
	)
}

describe('ConfirmDeleteDialog', () => {
	it('stays open and shows the error on a failed mutation, instead of closing on click', async () => {
		render(<DeleteHarness confirm={() => Promise.reject(new Error('network down'))} />)

		fireEvent.click(screen.getByText('common.delete'))

		expect(await screen.findByText('common.mutationError')).not.toBeNull()
		// The dialog itself never unmounted — title/description are still there.
		expect(screen.getByText('common.deleteConfirmTitle')).not.toBeNull()
	})

	it('resolves a FORBIDDEN error to the dedicated insufficient-role copy', async () => {
		render(<DeleteHarness confirm={() => Promise.reject(trpcError('FORBIDDEN'))} />)

		fireEvent.click(screen.getByText('common.delete'))

		expect(await screen.findByText('common.insufficientRole')).not.toBeNull()
	})

	it('closes only once the mutation actually succeeds', async () => {
		render(<DeleteHarness confirm={() => Promise.resolve()} />)

		fireEvent.click(screen.getByText('common.delete'))

		// The harness's own `onSuccess` (setOpen(false)) is the only thing that
		// closes it — once the promise resolves, the dialog unmounts.
		await vi.waitFor(() => {
			expect(screen.queryByText('common.deleteConfirmTitle')).toBeNull()
		})
	})

	it('never invokes onConfirm twice for a single click', () => {
		const onConfirm = vi.fn()
		render(
			<ConfirmDeleteDialog
				open
				onOpenChange={vi.fn()}
				name="Alpha 1"
				isPending={false}
				onConfirm={onConfirm}
			/>,
		)

		fireEvent.click(screen.getByText('common.delete'))

		expect(onConfirm).toHaveBeenCalledTimes(1)
	})

	it('disables the action and shows an in-progress label while pending', () => {
		render(
			<ConfirmDeleteDialog
				open
				onOpenChange={vi.fn()}
				name="Alpha 1"
				isPending
				onConfirm={vi.fn()}
			/>,
		)

		const button = screen.getByText('common.deleting')
		expect(button.closest('button')).not.toBeNull()
		expect(button.closest('button')?.disabled).toBe(true)
	})

	it('disables Cancel and swallows an Escape dismiss while pending, so the pending/error state survives every dismiss path, not just the destructive button', () => {
		const onOpenChange = vi.fn()
		render(
			<ConfirmDeleteDialog
				open
				onOpenChange={onOpenChange}
				name="Alpha 1"
				isPending
				onConfirm={vi.fn()}
			/>,
		)

		const cancelButton = screen.getByText('common.cancel').closest('button')
		expect(cancelButton?.disabled).toBe(true)

		fireEvent.keyDown(document, { key: 'Escape' })
		expect(onOpenChange).not.toHaveBeenCalled()
	})

	it('lets Cancel close it normally once nothing is pending', () => {
		const onOpenChange = vi.fn()
		render(
			<ConfirmDeleteDialog
				open
				onOpenChange={onOpenChange}
				name="Alpha 1"
				isPending={false}
				onConfirm={vi.fn()}
			/>,
		)

		fireEvent.click(screen.getByText('common.cancel'))

		expect(onOpenChange).toHaveBeenCalledWith(false)
	})
})
