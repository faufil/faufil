import { handlePushMessage, resetPushMessageDedupForTests } from './push-message'
import {
	notificationKeySeenBefore,
	resetShownNotificationKeysForTests,
} from './shown-notification-keys'

const payload = {
	code: 'MESSAGE_SENT',
	operationId: 'op-1',
	logEntryId: 'log-1',
	level: '2',
	target: 'Messages',
	renderMode: 'alert',
}

function recordingDeps(isSuppressed?: (target: string) => boolean) {
	const displayed: Array<{ id?: string; title: string }> = []
	return {
		displayed,
		deps: {
			translate: (key: string) => key,
			displayPush: async (content: { id?: string; title: string }) => {
				displayed.push(content)
			},
			isSuppressed,
		},
	}
}

beforeEach(() => {
	resetPushMessageDedupForTests()
	resetShownNotificationKeysForTests()
})

// One notification per event, whether the push or the app's own poll gets there first.
describe('handlePushMessage', () => {
	it('skips a push whose key the app already rang for, and shows a new one under its key', async () => {
		const { deps, displayed } = recordingDeps()
		// The Responsable's own poll already rang for this Alerte.
		notificationKeySeenBefore('alert-polled')

		await handlePushMessage(JSON.stringify({ ...payload, collapseKey: 'alert-polled' }), deps)
		await handlePushMessage(JSON.stringify({ ...payload, collapseKey: 'message-m1' }), deps)

		expect(displayed.map((n) => n.id)).toEqual(['message-m1'])
		// The Message poll that lands afterwards finds the key taken and stays quiet.
		expect(notificationKeySeenBefore('message-m1')).toBe(true)
	})

	it('shows nothing while the tab it opens is on screen, but remembers it', async () => {
		const { deps, displayed } = recordingDeps((target) => target === 'Messages')

		await handlePushMessage(JSON.stringify({ ...payload, collapseKey: 'message-on-screen' }), deps)

		expect(displayed).toEqual([])
		expect(notificationKeySeenBefore('message-on-screen')).toBe(true)
	})

	// The app on screen already told the person their SOS was lifted.
	it('stays quiet for a lifted SOS the live event already announced', async () => {
		const { deps, displayed } = recordingDeps()
		notificationKeySeenBefore('alert-a1-lifted')
		const lifted = { ...payload, code: 'SOS_LIFTED', target: 'Me', collapseKey: 'alert-a1-lifted' }

		await handlePushMessage(JSON.stringify(lifted), deps)

		expect(displayed).toEqual([])
	})

	it('shows a lifted SOS even with the Me tab on screen', async () => {
		const { deps, displayed } = recordingDeps((target) => target === 'Me')
		const lifted = { ...payload, code: 'SOS_LIFTED', target: 'Me', collapseKey: 'alert-a2-lifted' }

		await handlePushMessage(JSON.stringify(lifted), deps)

		expect(displayed.map((n) => n.id)).toEqual(['alert-a2-lifted'])
	})
})
