import { useNavigate, useRouter, useSearch } from '@tanstack/react-router'
import { useMemo } from 'react'

import type { ThreadTarget } from '../messages-panel-helpers'
import { decodeThreadSearch, encodeThreadSearch } from './phone-thread-search'

/** Where the open fil lives, and how the panel leaves for the map: the address in the workspace,
 * a state in the public link, which has no routes. */
export interface PhoneThreadNav {
	selected: ThreadTarget | null
	open: (target: ThreadTarget | null, replace: boolean) => void
	back: () => void
	goToMap: () => void
}

export function useAddressThreadNav(operationId: string): PhoneThreadNav {
	const navigate = useNavigate()
	const router = useRouter()
	const fil = useSearch({ strict: false, select: (search) => (search as { fil?: string }).fil })
	const selected = useMemo(() => decodeThreadSearch(fil), [fil])

	function open(target: ThreadTarget | null, replace: boolean) {
		navigate({
			to: '/operations/$operationId/messages',
			params: { operationId },
			search: (prev) => ({ ...prev, fil: target ? encodeThreadSearch(target) : undefined }),
			replace,
		})
	}
	return {
		selected,
		open,
		back: () => {
			if (router.history.canGoBack()) router.history.back()
			else open(null, true)
		},
		// The map is behind Pilotage: showing something on it goes there, the back button returns.
		goToMap: () =>
			navigate({
				to: '/operations/$operationId/equipes',
				params: { operationId },
				search: ({ fil: _fil, ...prev }: Record<string, unknown>) => prev,
			}),
	}
}
