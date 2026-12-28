import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
	type MeasureContext,
	REFUSED_KEY,
	countPageView,
	externalReferrer,
	isNewPage,
	isRefused,
	setRefused,
} from '../src/audience'

// Pages lues de docs.faufil.org, envoyées à notre Umami.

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

function context(overrides: Partial<MeasureContext> = {}): MeasureContext {
	return {
		production: true,
		hostname: 'docs.faufil.org',
		doNotTrack: null,
		storage: memoryStorage(),
		...overrides,
	}
}

function sentBodies(fetchMock: ReturnType<typeof vi.fn>) {
	return fetchMock.mock.calls.map(([, init]) => JSON.parse((init as RequestInit).body as string))
}

afterEach(() => {
	vi.unstubAllGlobals()
})

describe('countPageView', () => {
	it("envoie l'adresse de la page, et compte /en/... à part de /...", () => {
		const fetchMock = vi.fn().mockResolvedValue(new Response())
		vi.stubGlobal('fetch', fetchMock)

		countPageView('/securite/sos', undefined, context())
		countPageView('/en/securite/sos', undefined, context())

		expect(fetchMock).toHaveBeenCalledTimes(2)
		const [url, init] = fetchMock.mock.calls[0]
		expect(url).toBe('https://stats.faufil.app/api/send')
		expect(init).toMatchObject({ method: 'POST', keepalive: true, credentials: 'omit' })
		expect(sentBodies(fetchMock)).toEqual([
			{
				type: 'event',
				payload: {
					website: '3fc5a28a-a5c3-46f9-a331-8df4de86a032',
					hostname: 'docs.faufil.org',
					url: '/securite/sos',
				},
			},
			{
				type: 'event',
				payload: {
					website: '3fc5a28a-a5c3-46f9-a331-8df4de86a032',
					hostname: 'docs.faufil.org',
					url: '/en/securite/sos',
				},
			},
		])
	})

	it('joint la provenance quand elle est donnée', () => {
		const fetchMock = vi.fn().mockResolvedValue(new Response())
		vi.stubGlobal('fetch', fetchMock)

		countPageView('/', 'https://faufil.org', context())

		expect(sentBodies(fetchMock)[0].payload.referrer).toBe('https://faufil.org')
	})

	it("n'envoie rien après un refus, ni en développement, ni hors de docs.faufil.org, ni avec Do Not Track", () => {
		const fetchMock = vi.fn().mockResolvedValue(new Response())
		vi.stubGlobal('fetch', fetchMock)
		const refused = memoryStorage()
		setRefused(true, refused)

		countPageView('/', undefined, context({ storage: refused }))
		countPageView('/', undefined, context({ production: false }))
		countPageView('/', undefined, context({ hostname: 'localhost' }))
		countPageView('/', undefined, context({ hostname: 'docs.navis.earth' }))
		countPageView('/', undefined, context({ doNotTrack: '1' }))

		expect(fetchMock).not.toHaveBeenCalled()
	})

	it('ignore un serveur injoignable, sans erreur ni nouvel essai', async () => {
		const fetchMock = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
		vi.stubGlobal('fetch', fetchMock)

		expect(() => countPageView('/', undefined, context())).not.toThrow()
		await new Promise((resolve) => setTimeout(resolve, 0))

		expect(fetchMock).toHaveBeenCalledTimes(1)
	})

	it('ignore un fetch qui lève tout de suite', () => {
		vi.stubGlobal('fetch', () => {
			throw new TypeError('blocked')
		})

		expect(() => countPageView('/', undefined, context())).not.toThrow()
	})
})

describe('refus', () => {
	it('se garde dans le stockage du navigateur, et se lève', () => {
		const storage = memoryStorage()
		expect(isRefused(storage)).toBe(false)

		setRefused(true, storage)
		expect(storage.getItem(REFUSED_KEY)).not.toBeNull()
		expect(isRefused(storage)).toBe(true)

		setRefused(false, storage)
		expect(isRefused(storage)).toBe(false)
	})

	it('compte comme accepté quand le stockage est bloqué', () => {
		const blocked = {
			getItem: () => {
				throw new Error('SecurityError')
			},
		} as unknown as Storage
		expect(isRefused(blocked)).toBe(false)
		expect(isRefused(undefined)).toBe(false)
	})
})

describe('externalReferrer', () => {
	it('réduit la provenance à son domaine', () => {
		expect(externalReferrer('https://www.qwant.com/?q=faufil+sos#top')).toBe(
			'https://www.qwant.com',
		)
	})

	it('ne donne rien pour le site lui-même, une provenance vide ou illisible', () => {
		expect(externalReferrer('https://docs.faufil.org/securite/sos')).toBeUndefined()
		expect(externalReferrer('')).toBeUndefined()
		expect(externalReferrer('pas une adresse')).toBeUndefined()
	})
})

describe('isNewPage', () => {
	it("compte la première page et un changement d'adresse", () => {
		expect(isNewPage({ pathname: '/securite/sos' }, null)).toBe(true)
		expect(isNewPage({ pathname: '/securite/sos' }, { pathname: '/' })).toBe(true)
	})

	it("ne compte pas un changement d'ancre ni de paramètres", () => {
		expect(isNewPage({ pathname: '/securite/sos' }, { pathname: '/securite/sos' })).toBe(false)
	})
})

describe('pages livrées dans l’App Terrain', () => {
	it('ne contiennent rien de la mesure', () => {
		const roots = ['docs', 'i18n/en/docusaurus-plugin-content-docs/current']
		const offenders: string[] = []
		for (const root of roots) {
			for (const entry of readdirSync(join(__dirname, '..', root), { recursive: true })) {
				const path = join(__dirname, '..', root, String(entry))
				if (!/\.mdx?$/.test(path)) continue
				const text = readFileSync(path, 'utf8')
				if (/^app: true$/m.test(text) && /stats\.faufil\.app|faufil-mesure|<script/i.test(text)) {
					offenders.push(path)
				}
			}
		}
		expect(offenders).toEqual([])
	})
})
