import type { FamilyNotification } from '.'
import { handlePushMessage, resetPushMessageDedupForTests } from './push-message'

const opened = {
	code: 'OPERATION_OPENED',
	operationId: 'op-1',
	logEntryId: 'log-1',
	level: '2',
	target: 'Me',
	renderMode: 'alert',
	family: 'destination',
	displayKey: 'operation-opened:op-1',
}

function setUp(onScreen: string | null = null, status = 'ACTIVE') {
	const displayed: FamilyNotification[] = []
	const fetchContent = jest.fn()
	return {
		displayed,
		fetchContent,
		deps: {
			translate: (key: string) => key,
			displayPush: async (content: FamilyNotification) => {
				displayed.push(content)
			},
			fetchContent,
			// The Me tab is on screen, for another Operation.
			isSuppressed: (target: string) => target === 'Me',
			operationOpened: { onScreen: () => onScreen, status: async () => status },
		},
	}
}

beforeEach(resetPushMessageDedupForTests)

describe('« Opération ouverte » on the phone', () => {
	it('rings as a Destination with « Ouvrir », whatever tab another Operation shows', async () => {
		const { deps, displayed, fetchContent } = setUp('op-2')
		await handlePushMessage(JSON.stringify(opened), deps)
		expect(displayed).toHaveLength(1)
		expect(displayed[0]).toMatchObject({
			id: 'operation-opened:op-1',
			title: 'field.notifications.push.operationOpened.title',
			body: 'field.notifications.push.operationOpened.body',
			family: 'destination',
			category: 'operation-opened',
			buttons: [{ id: 'open', title: 'field.notifications.actions.open' }],
			data: { code: 'OPERATION_OPENED', operationId: 'op-1', target: 'Me' },
		})
		// Its text is the categorical one: nothing to ask the server.
		expect(fetchContent).not.toHaveBeenCalled()
	})

	it('shows once per opening', async () => {
		const { deps, displayed } = setUp()
		await handlePushMessage(JSON.stringify(opened), deps)
		await handlePushMessage(JSON.stringify(opened), deps)
		expect(displayed).toHaveLength(1)
	})

	it('shows nothing with this Operation on screen', async () => {
		const { deps, displayed } = setUp('op-1')
		await handlePushMessage(JSON.stringify(opened), deps)
		expect(displayed).toEqual([])
	})

	it('shows nothing when the Operation closed before the push arrived', async () => {
		const { deps, displayed } = setUp(null, 'CLOSED')
		await handlePushMessage(JSON.stringify(opened), deps)
		expect(displayed).toEqual([])
	})
})
