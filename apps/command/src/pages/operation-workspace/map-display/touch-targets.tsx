import { createContext, useContext } from 'react'

import { HelpHint } from '@/components/ui/help-hint'

// On a phone, « Affichage de la carte » has the same pieces, bigger: every target a finger
// touches is 44 px at least.
const TouchContext = createContext(false)
export const TouchTargets = TouchContext.Provider
export const useTouchTargets = () => useContext(TouchContext)

// The "?" is drawn at 16 px either way; on a phone its button reaches 44 px around it.
export function Help({ i18nKey }: { i18nKey: string }) {
	const touch = useTouchTargets()
	return <HelpHint i18nKey={i18nKey} className={touch ? '-m-3.5 size-11' : undefined} />
}
