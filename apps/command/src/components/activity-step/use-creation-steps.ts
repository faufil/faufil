import {
	ACTIVITIES,
	type ActivityId,
	type ActivityLocale,
	DEFAULT_ACTIVITY_ID,
} from '@faufil/domain'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

// The two steps of an Organization's creation: the form, then its Activity. The
// focus moves to the step's title on every move, unless the move says where it goes (a field
// the server refused). The Activity stays chosen across moves, and the form's own values
// stay in react-hook-form, so « Retour » loses nothing.
export type CreationStep = 1 | 2

export function useCreationSteps() {
	const { i18n } = useTranslation()
	const [step, setStep] = useState<CreationStep>(1)
	const [activity, setActivity] = useState<ActivityId>(DEFAULT_ACTIVITY_ID)
	const titleRef = useRef<HTMLHeadingElement>(null)
	const moved = useRef(false)
	const focusAfterMove = useRef<(() => void) | null>(null)

	// biome-ignore lint/correctness/useExhaustiveDependencies: runs on each move between steps
	useEffect(() => {
		if (!moved.current) return
		const focus = focusAfterMove.current
		focusAfterMove.current = null
		if (focus) focus()
		else titleRef.current?.focus()
	}, [step])

	function goTo(next: CreationStep, focus?: () => void) {
		moved.current = true
		focusAfterMove.current = focus ?? null
		setStep(next)
	}

	// Back to a fresh step 1, without moving the focus (a dialog closed then opened again).
	function reset() {
		moved.current = false
		setStep(1)
		setActivity(DEFAULT_ACTIVITY_ID)
	}

	return {
		step,
		goTo,
		reset,
		titleRef,
		activity,
		setActivity,
		locale: activityLocaleOf(i18n.resolvedLanguage ?? i18n.language),
	}
}

// The Type names are written in the language of the person who creates.
export function activityLocaleOf(language: string | undefined): ActivityLocale {
	return language?.startsWith('en') ? 'en' : 'fr'
}

export function activityName(id: ActivityId, locale: ActivityLocale): string {
	return ACTIVITIES.find((activity) => activity.id === id)?.name[locale] ?? id
}
