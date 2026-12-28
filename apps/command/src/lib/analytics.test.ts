import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'

import {
	ANALYTICS_OPT_OUT_KEY,
	type AnalyticsEnv,
	createAnalytics,
	externalReferrer,
} from './analytics'
import { actionForMutation } from './analytics-events'
import { trackMutations } from './audience-tracking'

const CONFIG = { url: 'https://stats.example/', siteId: 'site-1' }

function memoryStorage(): Storage {
	const values = new Map<string, string>()
	return {
		get length() {
			return values.size
		},
		clear: () => values.clear(),
		getItem: (key) => values.get(key) ?? null,
		key: (index) => [...values.keys()][index] ?? null,
		removeItem: (key) => void values.delete(key),
		setItem: (key, value) => void values.set(key, value),
	}
}

function setup(overrides: Partial<AnalyticsEnv> = {}) {
	const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response(null))
	const storage = memoryStorage()
	const env: AnalyticsEnv = {
		config: CONFIG,
		fetch,
		storage: () => storage,
		doNotTrack: () => false,
		hostname: () => 'faufil.app',
		referrer: () => 'https://exemple.org/page?x=1',
		...overrides,
	}
	return { analytics: createAnalytics(env), env, fetch, storage }
}

function sentBodies(fetch: ReturnType<typeof setup>['fetch']) {
	return fetch.mock.calls.map(([, init]) => JSON.parse(String(init?.body)))
}

describe('analytics', () => {
	it('sends one POST with only the listed fields', () => {
		const { analytics, fetch } = setup()
		analytics.trackPage('/operations/$operationId/messages', '/operations/abc/messages')
		analytics.trackAction('message_envoye')

		expect(fetch).toHaveBeenCalledTimes(2)
		const [url, init] = fetch.mock.calls[0] ?? []
		expect(url).toBe('https://stats.example/api/send')
		expect(init).toMatchObject({ method: 'POST', keepalive: true, credentials: 'omit' })

		const [page, action] = sentBodies(fetch)
		expect(Object.keys(page)).toEqual(['type', 'payload'])
		expect(page).toEqual({
			type: 'event',
			payload: {
				website: 'site-1',
				hostname: 'faufil.app',
				url: '/operations/$operationId/messages',
				referrer: 'https://exemple.org',
			},
		})
		expect(action).toEqual({
			type: 'event',
			payload: {
				website: 'site-1',
				hostname: 'faufil.app',
				url: '/operations/$operationId/messages',
				name: 'message_envoye',
			},
		})
	})

	it('sends the referrer on the first page only', () => {
		const { analytics, fetch } = setup()
		analytics.trackPage('/', '/')
		analytics.trackPage('/profile', '/profile')
		expect(sentBodies(fetch).map((body) => body.payload.referrer)).toEqual([
			'https://exemple.org',
			undefined,
		])
	})

	it('drops a referrer from the site itself', () => {
		expect(externalReferrer('https://faufil.app/login', 'faufil.app')).toBeUndefined()
		expect(externalReferrer('', 'faufil.app')).toBeUndefined()
		expect(externalReferrer('https://docs.faufil.org/a#b', 'faufil.app')).toBe(
			'https://docs.faufil.org',
		)
	})

	it('does not count a map move as a page', () => {
		const { analytics, fetch } = setup()
		analytics.trackPage('/operations/$operationId', '/operations/abc')
		analytics.trackPage('/operations/$operationId', '/operations/abc')
		expect(fetch).toHaveBeenCalledTimes(1)
	})

	it('sends nothing and shows no switch without a configured address', () => {
		const { analytics, fetch } = setup({ config: undefined })
		analytics.trackPage('/', '/')
		analytics.trackAction('connexion')
		expect(fetch).not.toHaveBeenCalled()
		expect(analytics.configured).toBe(false)
	})

	it('sends nothing after a refusal, even after a reload', () => {
		const first = setup()
		first.analytics.setOptedOut(true)
		first.analytics.trackPage('/', '/')
		expect(first.fetch).not.toHaveBeenCalled()
		expect(first.storage.getItem(ANALYTICS_OPT_OUT_KEY)).toBe('1')

		const reloaded = setup({ storage: () => first.storage })
		expect(reloaded.analytics.isOptedOut()).toBe(true)
		reloaded.analytics.trackPage('/', '/')
		reloaded.analytics.trackAction('connexion')
		expect(reloaded.fetch).not.toHaveBeenCalled()
	})

	it('keeps a refusal for the open page when storage is blocked', () => {
		const { analytics, fetch } = setup({
			storage: () => {
				throw new Error('blocked')
			},
		})
		analytics.setOptedOut(true)
		analytics.trackPage('/', '/')
		expect(fetch).not.toHaveBeenCalled()
	})

	it('sends nothing under Do Not Track', () => {
		const { analytics, fetch } = setup({ doNotTrack: () => true })
		analytics.trackPage('/', '/')
		expect(fetch).not.toHaveBeenCalled()
	})

	it('stays quiet when the stats server cannot be reached', async () => {
		const unhandled = vi.fn()
		process.on('unhandledRejection', unhandled)
		const { analytics } = setup({
			fetch: vi.fn(async () => {
				throw new TypeError('Failed to fetch')
			}),
		})
		expect(() => analytics.trackPage('/', '/')).not.toThrow()
		await new Promise((resolve) => setTimeout(resolve, 0))
		process.off('unhandledRejection', unhandled)
		expect(unhandled).not.toHaveBeenCalled()
	})
})

describe('actions read from the mutation cache', () => {
	function client(track: (name: string) => void) {
		const queryClient = new QueryClient()
		trackMutations(queryClient, { trackAction: track })
		return queryClient
	}

	it('sends the action name after a successful mutation', async () => {
		const track = vi.fn()
		const queryClient = client(track)
		await queryClient
			.getMutationCache()
			.build(queryClient, { mutationKey: [['message', 'send']], mutationFn: async () => 'ok' })
			.execute({ text: 'secret' })
		expect(track).toHaveBeenCalledWith('message_envoye')
	})

	it('sends nothing for a failed mutation', async () => {
		const track = vi.fn()
		const queryClient = client(track)
		const mutation = queryClient.getMutationCache().build(queryClient, {
			mutationKey: [['message', 'send']],
			mutationFn: async () => {
				throw new Error('refused')
			},
		})
		await expect(mutation.execute({})).rejects.toThrow('refused')
		expect(track).not.toHaveBeenCalled()
	})

	it('reads only the status of operation.update', () => {
		const key = [['operation', 'update']]
		expect(actionForMutation(key, { id: 'x', status: 'ACTIVE' })).toBe('operation_demarree')
		expect(actionForMutation(key, { id: 'x', status: 'CLOSED' })).toBe('operation_cloturee')
		expect(actionForMutation(key, { id: 'x', name: 'Nouveau nom' })).toBeUndefined()
	})

	it('ignores a mutation outside the table', () => {
		expect(actionForMutation([['asset', 'delete']], {})).toBeUndefined()
		expect(actionForMutation(undefined, {})).toBeUndefined()
	})
})
