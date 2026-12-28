import { type AnyRoute, createRoute } from '@tanstack/react-router'

import { OperationPlusTab } from './phone-plus-page'

// `plus`, under the map layout so the map stays mounted behind the page. Built here,
// not in router.tsx, which the file-size ratchet keeps from growing.
export function phonePlusRoute<TParent extends AnyRoute>(parent: TParent) {
	return createRoute({ getParentRoute: () => parent, path: 'plus', component: OperationPlusTab })
}
