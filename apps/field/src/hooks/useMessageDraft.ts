import AsyncStorage from '@react-native-async-storage/async-storage'
import { useCallback, useEffect, useState } from 'react'

// The text being written survives the app being killed: Android often ends the app
// while its camera app is open, and the person comes back to an empty field otherwise. One
// draft per phone, for the Operation it was written in. Wiped with the rest at sign-out.
export const MESSAGE_DRAFT_STORAGE_KEY = 'faufil-field-message-draft'

interface StoredDraft {
	operationId: string
	text: string
}

function parse(raw: string | null): StoredDraft | null {
	try {
		const value = raw ? (JSON.parse(raw) as Partial<StoredDraft>) : null
		return typeof value?.operationId === 'string' && typeof value.text === 'string'
			? { operationId: value.operationId, text: value.text }
			: null
	} catch {
		return null
	}
}

export function useMessageDraft(operationId: string): [string, (text: string) => void] {
	const [draft, setDraftState] = useState('')

	useEffect(() => {
		let cancelled = false
		AsyncStorage.getItem(MESSAGE_DRAFT_STORAGE_KEY)
			.then((raw) => {
				const stored = parse(raw)
				if (cancelled || stored?.operationId !== operationId) return
				// Whatever was typed since the screen opened wins over the saved copy.
				setDraftState((current) => current || stored.text)
			})
			.catch(() => {
				// No saved draft to give back: the field simply starts empty.
			})
		return () => {
			cancelled = true
		}
	}, [operationId])

	const setDraft = useCallback(
		(text: string) => {
			setDraftState(text)
			const stored: StoredDraft = { operationId, text }
			AsyncStorage.setItem(MESSAGE_DRAFT_STORAGE_KEY, JSON.stringify(stored)).catch(() => {
				// A draft that could not be saved is still on screen.
			})
		},
		[operationId],
	)

	return [draft, setDraft]
}
