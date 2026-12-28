// Branche la mesure d'audience sur l'app : une page vue par chemin résolu,
// envoyée sous son modèle de route, et une action après une mutation réussie, sous son seul nom.

import type { QueryClient } from '@tanstack/react-query'
import type { AnyRouter } from '@tanstack/react-router'
import { type Analytics, analytics } from './analytics'
import { actionForMutation, pageTemplate } from './analytics-events'

type Tracker = Pick<Analytics, 'trackAction' | 'trackPage'>

export function trackMutations(queryClient: QueryClient, tracker: Pick<Tracker, 'trackAction'>) {
	return queryClient.getMutationCache().subscribe((event) => {
		if (event.type !== 'updated' || event.action.type !== 'success') return
		const { mutationKey } = event.mutation.options
		const action = actionForMutation(mutationKey, event.mutation.state.variables)
		if (action) tracker.trackAction(action)
	})
}

export function trackPages(router: AnyRouter, tracker: Pick<Tracker, 'trackPage'>) {
	return router.subscribe('onResolved', ({ toLocation }) => {
		tracker.trackPage(pageTemplate(router.state.matches), toLocation.pathname)
	})
}

export function startAudienceTracking(router: AnyRouter, queryClient: QueryClient) {
	trackMutations(queryClient, analytics)
	trackPages(router, analytics)
}
