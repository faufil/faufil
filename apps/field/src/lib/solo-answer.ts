import AsyncStorage from '@react-native-async-storage/async-storage'

import { SOLO_CHECK_IN_ACTION_ID, cancelSoloNotifications } from './notifications/solo-outing'
import type { NotificationData } from './notifications/types'
import { alarmNotificationIds } from './solo-outing-schedule'

// « Tout va bien » pressed with no Sortie screen to take the answer (app in the
// background or not running, Operation picker, another Operation): it is kept, with the time
// of the press, until it reaches the outbox, through the Sortie's section when it is
// mounted, through `deliverSoloAnswer` otherwise.
export const SOLO_ANSWER_STORAGE_KEY = 'faufil-field-solo-answer'

export interface SoloAnswer {
	outingId: string
	operationId?: string
	at: number
}

// The Operations whose Sortie section is mounted: it takes its own answers.
const claims: string[] = []
const releaseListeners = new Set<() => void>()

export function claimSoloAnswers(operationId: string): () => void {
	claims.push(operationId)
	return () => {
		claims.splice(claims.indexOf(operationId), 1)
		for (const listener of releaseListeners) listener()
	}
}

export function onSoloClaimReleased(listener: () => void): () => void {
	releaseListeners.add(listener)
	return () => {
		releaseListeners.delete(listener)
	}
}

export function isSoloAnswerClaimed(operationId: unknown): boolean {
	return claims.some((claimed) => claimed === operationId)
}

export function hasSoloClaim(): boolean {
	return claims.length > 0
}

const listeners = new Set<() => void>()

export function onSoloAnswer(listener: () => void): () => void {
	listeners.add(listener)
	return () => {
		listeners.delete(listener)
	}
}

export async function keepSoloAnswer(data: NotificationData | undefined): Promise<void> {
	const outingId = data?.soloOutingId
	if (data?.action !== SOLO_CHECK_IN_ACTION_ID || typeof outingId !== 'string') return
	const operationId = typeof data.operationId === 'string' ? data.operationId : undefined
	const answer: SoloAnswer = { outingId, operationId, at: Date.now() }
	await AsyncStorage.setItem(SOLO_ANSWER_STORAGE_KEY, JSON.stringify(answer))
	// The alarm stops at the answer, whether or not the app comes to the front.
	await cancelSoloNotifications(alarmNotificationIds(outingId))
	for (const listener of listeners) listener()
}

export async function peekSoloAnswer(): Promise<SoloAnswer | null> {
	try {
		const raw = await AsyncStorage.getItem(SOLO_ANSWER_STORAGE_KEY)
		return raw ? (JSON.parse(raw) as SoloAnswer) : null
	} catch {
		return null
	}
}

// Hands the kept answer over once.
export async function takeSoloAnswer(outingId: string): Promise<SoloAnswer | null> {
	try {
		const answer = await peekSoloAnswer()
		if (answer?.outingId !== outingId) return null
		await AsyncStorage.removeItem(SOLO_ANSWER_STORAGE_KEY)
		return answer
	} catch {
		return null
	}
}
