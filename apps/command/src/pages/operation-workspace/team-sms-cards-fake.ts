import type { TeamSmsSettings } from '@faufil/domain'
import { useSyncExternalStore } from 'react'
import { vi } from 'vitest'

// Tests only: `@tanstack/react-query` and `@/lib/trpc` for the team SMS cards, the query cache a tiny
// store so a saved value re-renders the cards like the real cache does. Mock both modules with
// `() => import('./team-sms-cards-fake')`.
let settings: TeamSmsSettings
const listeners = new Set<() => void>()
function subscribe(listener: () => void) {
	listeners.add(listener)
	return () => listeners.delete(listener)
}

export function setSettings(patch: Partial<TeamSmsSettings>) {
	settings = { ...settings, ...patch }
	for (const listener of listeners) listener()
}

export function resetSettings() {
	settings = { number: null, name: null, enabled: false, teammatesEnabled: false }
}

export const mutateAsync = vi.fn((input: Partial<TeamSmsSettings>) =>
	Promise.resolve({ ...settings, ...input }),
)

export function useQuery() {
	return { data: useSyncExternalStore(subscribe, () => settings) }
}

export function useMutation(options: { onSuccess?: (saved: TeamSmsSettings) => void }) {
	return {
		mutateAsync: async (input: Partial<TeamSmsSettings>) => {
			const saved = await mutateAsync(input)
			options.onSuccess?.(saved)
			return saved
		},
		isPending: false,
	}
}

export function useQueryClient() {
	return { setQueryData: (_key: unknown, saved: TeamSmsSettings) => setSettings(saved) }
}

// Every call hands back its argument, so `mutationOptions({ onSuccess })` keeps its callback.
function makeAutoTrpc(): unknown {
	const callable = (options?: unknown) => options ?? {}
	return new Proxy(callable, { get: () => makeAutoTrpc() })
}

export function useTRPC() {
	return makeAutoTrpc()
}
