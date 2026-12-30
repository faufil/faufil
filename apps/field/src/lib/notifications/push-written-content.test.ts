import type { NotificationContent } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'

import type { FamilyNotification } from '.'
import { CONTENT_WAIT_MS, displayWrittenPush } from './push-written-content'

const t = createI18nInstance('fr').t
const push = { logEntryId: 'entry-1', code: 'MESSAGE_SENT' }
const generic = {
	family: 'message',
	title: 'Nouveau message',
	body: 'Vous avez reçu un message.',
	data: { target: 'Messages' },
} as const
const message: NotificationContent = {
	kind: 'message',
	authorName: 'Claire Morel',
	urgent: false,
	text: 'Rendez-vous décalé à 15 h au col.',
	attachments: [],
}

function deferred<T>() {
	let resolve: (value: T) => void = () => {}
	let reject: (error: unknown) => void = () => {}
	const promise = new Promise<T>((res, rej) => {
		resolve = res
		reject = rej
	})
	return { promise, resolve, reject }
}

// The ring never waits more than CONTENT_WAIT_MS for the server's text.
describe('displayWrittenPush', () => {
	let shown: FamilyNotification[]
	const displayPush = async (notification: FamilyNotification) => {
		shown.push(notification)
	}

	beforeEach(() => {
		shown = []
		jest.useFakeTimers()
	})
	afterEach(() => jest.useRealTimers())

	it('shows the server text when it comes in time', async () => {
		const done = displayWrittenPush(push, generic, 'message-1', {
			translate: t,
			displayPush,
			fetchContent: async () => message,
		})
		await done
		expect(shown).toEqual([
			expect.objectContaining({
				id: 'message-1',
				title: 'Claire Morel',
				body: 'Rendez-vous décalé à 15 h au col.',
				badge: { authorName: 'Claire Morel' },
			}),
		])
	})

	it('rings with the generic text after the wait, then replaces it without ringing', async () => {
		const answer = deferred<NotificationContent>()
		const done = displayWrittenPush(push, generic, 'message-1', {
			translate: t,
			displayPush,
			fetchContent: () => answer.promise,
		})
		await jest.advanceTimersByTimeAsync(CONTENT_WAIT_MS - 1)
		expect(shown).toEqual([])
		await jest.advanceTimersByTimeAsync(1)
		expect(shown).toEqual([expect.objectContaining({ id: 'message-1', body: generic.body })])
		expect(shown[0]?.silentUpdate).toBeUndefined()

		answer.resolve(message)
		await done
		expect(shown).toHaveLength(2)
		expect(shown[1]).toMatchObject({ id: 'message-1', title: 'Claire Morel', silentUpdate: true })
	})

	it('rings at once with the generic text when the server refuses or is unreachable', async () => {
		const onError = jest.fn()
		await displayWrittenPush(push, generic, 'message-1', {
			translate: t,
			displayPush,
			onError,
			fetchContent: () => Promise.reject(new Error('Network request failed')),
		})
		expect(shown).toEqual([expect.objectContaining({ title: generic.title })])
		// No name or text can be in an error the request never received.
		expect(onError).not.toHaveBeenCalled()
	})

	it('keeps the generic text without a session or for a lifted SOS', async () => {
		const fetchContent = jest.fn(async () => message)
		await displayWrittenPush(push, generic, 'message-1', { translate: t, displayPush })
		await displayWrittenPush({ ...push, code: 'SOS_LIFTED' }, generic, 'lifted', {
			translate: t,
			displayPush,
			fetchContent,
		})
		expect(fetchContent).not.toHaveBeenCalled()
		expect(shown.map((notification) => notification.title)).toEqual([generic.title, generic.title])
	})

	// « Répondre » only where the server said the person may write; nothing on an Alerte taken.
	describe('buttons', () => {
		const withButtons = { ...generic, category: 'message', buttons: [] }
		const fil = {
			messageId: 'm1',
			targetType: 'asset' as const,
			targetOrganizationId: null,
			targetTeamId: null,
			targetAssetId: 'asset-1',
		}

		it('adds « Répondre » with the fil to write into', async () => {
			await displayWrittenPush(push, withButtons, 'message-1', {
				translate: t,
				displayPush,
				fetchContent: async () => ({ ...message, reply: fil }),
			})
			expect(shown[0]?.buttons?.map((button) => button.title)).toEqual(['Répondre'])
			expect(shown[0]?.data).toMatchObject({ reply: fil })
		})

		it('shows no « Répondre » in a fil the person may not write in', async () => {
			await displayWrittenPush(push, withButtons, 'message-1', {
				translate: t,
				displayPush,
				fetchContent: async () => ({ ...message, reply: null }),
			})
			expect(shown[0]?.buttons).toEqual([])
			expect(shown[0]?.category).toBeUndefined()
		})

		it('drops the buttons of an Alerte taken in charge since the push', async () => {
			const alertGeneric = {
				family: 'sos',
				title: 'SOS',
				body: 'b',
				data: { target: 'Alerts' },
				category: 'alert',
				buttons: [{ id: 'acknowledge' as const, title: 'Prendre en charge' }],
			} as const
			await displayWrittenPush(
				{ logEntryId: 'e2', code: 'ALERT_RAISED' },
				alertGeneric,
				'alert-a1',
				{
					translate: t,
					displayPush,
					fetchContent: async () => ({
						kind: 'alert',
						event: 'raised',
						state: 'acknowledged',
						cause: 'sos',
						personName: 'Léa',
						assetName: 'VSAV 1',
						distanceMeters: null,
						expectedAt: null,
						unhandledMinutes: null,
					}),
				},
			)
			expect(shown[0]?.buttons).toEqual([])
		})
	})
})
