import { fireEvent, render, screen } from '@testing-library/react'
import { createRef, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { useMessageDrafts, useThreadDraft } from './message-drafts'
import { MessagesComposer } from './messages-composer'
import { type ThreadTarget, shouldSendOnKeyDown } from './messages-panel-helpers'

const ALL: ThreadTarget = {
	targetType: 'operation',
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: null,
}
const TWINGO: ThreadTarget = { ...ALL, targetType: 'asset', targetAssetId: 'asset-1' }

// Wired like MessagesPanel: the open fil's draft comes from the workspace
// store, Entrée goes through shouldSendOnKeyDown, and the send guard refuses
// a blank draft, then clears only the fil it sent to.
function Harness({
	sendMessage,
}: {
	sendMessage: (target: ThreadTarget, text: string, urgent: boolean) => void
}) {
	const store = useMessageDrafts()
	const [selected, setSelected] = useState<ThreadTarget>(TWINGO)
	const threadDraft = useThreadDraft(store, selected)

	function handleSend() {
		if (!threadDraft.text.trim()) return
		sendMessage(selected, threadDraft.text.trim(), threadDraft.urgent)
		threadDraft.clear()
	}

	return (
		<>
			<button type="button" onClick={() => setSelected(ALL)}>
				open-all
			</button>
			<button type="button" onClick={() => setSelected(TWINGO)}>
				open-twingo
			</button>
			<MessagesComposer
				composerRef={createRef<HTMLTextAreaElement>()}
				threadLabel="fil"
				draft={threadDraft.text}
				onDraftChange={threadDraft.setText}
				urgent={threadDraft.urgent}
				onUrgentChange={threadDraft.setUrgent}
				isBroadcastThread={selected.targetType === 'operation'}
				onKeyDown={(event) => {
					if (!shouldSendOnKeyDown(event.key, event.shiftKey)) return
					event.preventDefault()
					handleSend()
				}}
				onSend={handleSend}
				isSending={false}
				lockedReason={null}
			/>
		</>
	)
}

function composer() {
	return screen.getByRole('textbox') as HTMLTextAreaElement
}

describe('draft per fil, switching fil', () => {
	it('does not send a Moyen draft to the whole Opération after switching fil', () => {
		const sendMessage = vi.fn()
		render(<Harness sendMessage={sendMessage} />)

		fireEvent.change(composer(), { target: { value: 'Repli' } })
		fireEvent.click(screen.getByText('workspace.messages.urgent'))

		fireEvent.click(screen.getByText('open-all'))
		expect(composer().value).toBe('')
		fireEvent.keyDown(composer(), { key: 'Enter' })
		expect(sendMessage).not.toHaveBeenCalled()

		fireEvent.click(screen.getByText('open-twingo'))
		expect(composer().value).toBe('Repli')
		expect(
			screen.getByText('workspace.messages.urgent').closest('button')?.getAttribute('aria-pressed'),
		).toBe('true')

		fireEvent.keyDown(composer(), { key: 'Enter' })
		expect(sendMessage).toHaveBeenCalledTimes(1)
		expect(sendMessage).toHaveBeenCalledWith(TWINGO, 'Repli', true)
		expect(composer().value).toBe('')
	})
})
