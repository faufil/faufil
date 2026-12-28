import TestRenderer, { act } from 'react-test-renderer'

import { __resetSignOutResidueForTests, recordSignOutResidue } from '../lib/sign-out-residue-store'
import { useSignOutResidueMessage } from './useSignOutResidueMessage'

let hookResult: number | null

function Probe({ hasSession }: { hasSession: boolean }) {
	hookResult = useSignOutResidueMessage(hasSession)
	return null
}

async function renderProbe(hasSession: boolean) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(<Probe hasSession={hasSession} />)
	})
	return renderer
}

beforeEach(() => {
	__resetSignOutResidueForTests()
})

describe('useSignOutResidueMessage', () => {
	it('reports nothing on a cold start with no prior sign-out', async () => {
		await renderProbe(false)
		expect(hookResult).toBeNull()
	})

	it('reports nothing while a session is held', async () => {
		await renderProbe(true)
		expect(hookResult).toBeNull()
	})

	it('reports the residue once a live session transitions to signed-out', async () => {
		recordSignOutResidue(4)
		const renderer = await renderProbe(true)

		await act(async () => {
			renderer.update(<Probe hasSession={false} />)
		})

		expect(hookResult).toBe(4)
	})

	it('reports nothing on that same transition when the drain left no residue', async () => {
		const renderer = await renderProbe(true)

		await act(async () => {
			renderer.update(<Probe hasSession={false} />)
		})

		expect(hookResult).toBeNull()
	})

	it('does not re-announce on a later, unrelated re-render once already shown', async () => {
		recordSignOutResidue(2)
		const renderer = await renderProbe(true)
		await act(async () => {
			renderer.update(<Probe hasSession={false} />)
		})
		expect(hookResult).toBe(2)

		await act(async () => {
			renderer.update(<Probe hasSession={false} />)
		})
		expect(hookResult).toBe(2)
	})
})
