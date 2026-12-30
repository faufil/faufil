import { parseNotificationFamily } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'

import { getAuthToken, loadCachedToken } from '../auth-client'
import { loadStoredLanguage } from '../language'
import { drainOutboxOnce } from '../outbox-drain-once'
import { hasDrainLoop, requestOutboxDrain } from '../outbox-retry-bus'
import { type OutboxEntry, enqueueEntry } from '../poi-outbox'
import { loadPersistedPoiOutbox, readPoiOutbox, writePoiOutbox } from '../poi-outbox-store'
import { loadStoredSelection, resolveProfile } from '../server-profile'
import { keepSoloPress } from '../solo-press'
import { createFieldTrpcClient } from '../trpc'
import { backgroundContentFetcher } from './background-content'
import { isRepeatPress, keepInAppAction, pressKey } from './in-app-action'
import { familyChannelId, notificationProvider } from './index'
import {
	type AnswerAction,
	type AnswerDeps,
	answerFromNotification,
	outcomeTextKey,
} from './notification-answer'
import { SOLO_CHECK_IN_ACTION_ID } from './solo-outing'
import type { NotificationData } from './types'

// How long an open Operation's drain loop has before the notification says « Partira au retour ».
const LIVE_SEND_WAIT_MS = 8000

// Every button of every notification, pressed with the app closed, in the background or open.
export async function handleNotificationPress(
	data: NotificationData | undefined,
	deps: AnswerDeps = defaultAnswerDeps,
): Promise<void> {
	const action = data?.action
	// « Ouvrir » opens the app, which reads the press itself (useOperationOpenedNotification.ts).
	if (!data || action === undefined || action === 'default' || action === 'open') return
	if (action === SOLO_CHECK_IN_ACTION_ID) return keepSoloPress(data)
	if (action === 'accept' || action === 'reply') {
		// Two replies with different texts are two answers.
		if (isRepeatPress(`${pressKey(data)}:${String(data.input ?? '')}`)) return
		await answerFromNotification(action as AnswerAction, data, deps)
		return
	}
	await keepInAppAction(data)
}

function outcomeOf(entryId: string): boolean | 'refused' | null {
	const entry = readPoiOutbox().find((candidate) => candidate.id === entryId)
	if (!entry) return true
	return entry.status === 'failed' ? 'refused' : null
}

async function waitForLiveSend(entryId: string): Promise<boolean | 'refused'> {
	const until = Date.now() + LIVE_SEND_WAIT_MS
	while (Date.now() < until) {
		const outcome = outcomeOf(entryId)
		if (outcome !== null) return outcome
		await new Promise((resolve) => setTimeout(resolve, 500))
	}
	return false
}

async function queueAndSend(entry: OutboxEntry): Promise<boolean | 'refused'> {
	await loadPersistedPoiOutbox()
	const result = enqueueEntry(readPoiOutbox(), entry)
	if (!result.accepted) return 'refused'
	await writePoiOutbox(result.entries)
	// An open Operation has its own drain loop: two senders would break the order.
	if (hasDrainLoop()) {
		requestOutboxDrain()
		return waitForLiveSend(entry.id)
	}
	const client = createFieldTrpcClient(resolveProfile(await loadStoredSelection()))
	await drainOutboxOnce(client)
	return outcomeOf(entry.id) ?? false
}

// The pressed notification, its buttons gone, now says what happened.
async function show(...[outcome, action, data]: Parameters<AnswerDeps['show']>): Promise<void> {
	const id = typeof data.notificationId === 'string' ? data.notificationId : undefined
	if (!id) return
	const i18n = createI18nInstance(await loadStoredLanguage())
	const family = parseNotificationFamily(data.family) ?? 'information'
	const { action: _a, input: _i, notificationId: _n, notificationTitle, ...kept } = data
	await notificationProvider.displayNotification({
		id,
		title: typeof notificationTitle === 'string' ? notificationTitle : '',
		body: i18n.t(outcomeTextKey(outcome, action)),
		channelId: familyChannelId(family),
		family,
		data: kept,
		silentUpdate: true,
	})
}

const defaultAnswerDeps: AnswerDeps = {
	isSignedIn: async () => {
		await loadCachedToken()
		return Boolean(getAuthToken())
	},
	queueAndSend,
	show,
	fetchReplyTarget: async (logEntryId) => {
		const fetch = await backgroundContentFetcher()
		if (!fetch) throw new Error('signed out')
		const content = await fetch(logEntryId)
		return content.kind === 'message' ? (content.reply ?? null) : null
	},
}
