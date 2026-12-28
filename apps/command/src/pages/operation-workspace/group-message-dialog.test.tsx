import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { GroupMessageDialog, type GroupMessageRecipient } from './group-message-dialog'

vi.mock('react-i18next', () => ({
	useTranslation: () => ({
		t: (key: string, values?: { count?: number }) =>
			values?.count === undefined ? key : `${key}|${values.count}`,
	}),
}))

function recipients(count: number, notWritable: string[] = []): GroupMessageRecipient[] {
	return Array.from({ length: count }, (_, i) => {
		const name = `Binôme ${i + 1}`
		return { id: `a${i + 1}`, name, writable: !notWritable.includes(name) }
	})
}

// The « Message à chacun » window.
describe('GroupMessageDialog', () => {
	it('counts only the writable Moyens, and lists the others last, greyed', () => {
		render(
			<GroupMessageDialog
				recipients={recipients(3, ['Binôme 1'])}
				onSend={vi.fn()}
				onClose={vi.fn()}
			/>,
		)
		expect(screen.getByRole('heading').textContent).toBe('workspace.equipes.groupMessage.title|2')
		const items = within(screen.getByTestId('group-message-recipients')).getAllByRole('listitem')
		expect(items.map((item) => item.textContent)).toEqual([
			'Binôme 2',
			'Binôme 3',
			'Binôme 1workspace.equipes.groupMessage.notWritable',
		])
		expect(
			screen.getByRole('button', { name: 'workspace.equipes.groupMessage.send|2' }),
		).toBeDefined()
	})

	it('folds the writable recipients past five, and keeps the greyed ones in view', async () => {
		const user = userEvent.setup()
		const all = recipients(8, ['Binôme 7', 'Binôme 8'])
		render(<GroupMessageDialog recipients={all} onSend={vi.fn()} onClose={vi.fn()} />)
		const list = screen.getByTestId('group-message-recipients')
		const names = () =>
			within(list)
				.getAllByRole('listitem')
				.map((item) => item.textContent)
		expect(names()).toHaveLength(7)
		expect(names().slice(-2)).toEqual([
			'Binôme 7workspace.equipes.groupMessage.notWritable',
			'Binôme 8workspace.equipes.groupMessage.notWritable',
		])
		await user.click(
			screen.getByRole('button', { name: 'workspace.equipes.groupMessage.showAll|1' }),
		)
		expect(names()).toHaveLength(8)
		await user.click(
			screen.getByRole('button', { name: 'workspace.equipes.groupMessage.showLess' }),
		)
		expect(names()).toHaveLength(7)
	})

	it('sends the trimmed text on Entrée, then closes', async () => {
		const user = userEvent.setup()
		const onSend = vi.fn()
		const onClose = vi.fn()
		render(<GroupMessageDialog recipients={recipients(2)} onSend={onSend} onClose={onClose} />)
		await user.type(screen.getByRole('textbox'), '  Pause repas  {Enter}')
		expect(onSend).toHaveBeenCalledWith({ text: 'Pause repas', urgent: false })
		expect(onClose).toHaveBeenCalled()
	})
})
