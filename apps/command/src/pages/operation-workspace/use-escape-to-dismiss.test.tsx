import { fireEvent, render } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { SelectionBar } from './selection-bar'
import { useEscapeToDismiss } from './use-escape-to-dismiss'

// The bar mounts, and listens, before whatever is opened afterwards: the order the
// real map has, which is why registration order cannot settle who gets the key.
function Harness({ onClearSelection }: { onClearSelection: () => void }) {
	const [open, setOpen] = useState(false)
	useEscapeToDismiss(open, () => setOpen(false))
	return (
		<>
			<SelectionBar selectedAssetIds={new Set(['a1'])} onClearSelection={onClearSelection} />
			<button type="button" onClick={() => setOpen(true)}>
				open
			</button>
			{open && <span>opened</span>}
		</>
	)
}

describe('useEscapeToDismiss', () => {
	it('closes what is open first, and leaves the selection to the next Escape', () => {
		const onClearSelection = vi.fn()
		const view = render(<Harness onClearSelection={onClearSelection} />)
		fireEvent.click(view.getByRole('button', { name: 'open' }))

		fireEvent.keyDown(window, { key: 'Escape' })
		expect(view.queryByText('opened')).toBeNull()
		expect(onClearSelection).not.toHaveBeenCalled()

		fireEvent.keyDown(window, { key: 'Escape' })
		expect(onClearSelection).toHaveBeenCalledTimes(1)
	})

	it('does not consume an Escape meant for an open dialog', () => {
		const view = render(<Harness onClearSelection={vi.fn()} />)
		fireEvent.click(view.getByRole('button', { name: 'open' }))
		const dialog = document.createElement('div')
		dialog.setAttribute('role', 'dialog')
		document.body.appendChild(dialog)

		// `fireEvent` returns false when a listener called preventDefault.
		expect(fireEvent.keyDown(dialog, { key: 'Escape' })).toBe(true)
		dialog.remove()
	})
})
