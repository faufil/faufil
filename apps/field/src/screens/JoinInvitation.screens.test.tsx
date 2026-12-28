import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Image, Linking, Text, TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { __resetLiaisonForTests, recordTransport } from '../lib/liaison-store'
import { JoinCreateAccountScreen } from './JoinCreateAccountScreen'
import { JoinOperationScreen } from './JoinOperationScreen'

// Both screens a Join Link opens show who invites and what joining shares.

jest.mock(
	'react-native-safe-area-context',
	() => require('react-native-safe-area-context/jest/mock').default,
)

jest.mock('../lib/server-profile', () => ({
	useServerProfile: () => ({ profile: { apiUrl: 'http://localhost:3002' } }),
}))

const baseLink = {
	id: 'link-1',
	operationId: 'op-42',
	operationName: 'Reconnaissance du dimanche',
	role: 'MEMBER',
	organizationName: 'Association du Val' as string | null,
	organizationLogoUrl: null as string | null,
	owningOrganizationName: null as string | null,
	owningOrganizationLogoUrl: null as string | null,
	trial: false as boolean | undefined,
	revokedAt: null,
	operationClosed: false,
}
let mockLink = baseLink

jest.mock('../lib/trpc', () => ({
	useTRPC: () => ({
		operationJoinLink: {
			get: {
				queryOptions: () => ({
					queryKey: ['join-link'],
					queryFn: () => Promise.resolve(mockLink),
					initialData: mockLink,
				}),
			},
			join: { mutationOptions: (opts?: object) => ({ ...opts, mutationFn: jest.fn() }) },
		},
		operationMember: { listMine: { queryKey: () => ['listMine'] } },
	}),
}))

const i18n = createI18nInstance('fr')
let activeRenderer: TestRenderer.ReactTestRenderer | null = null
let activeQueryClient: QueryClient | null = null

afterEach(async () => {
	const renderer = activeRenderer
	if (renderer) await act(async () => renderer.unmount())
	activeQueryClient?.clear()
	activeRenderer = null
	activeQueryClient = null
	mockLink = baseLink
	__resetLiaisonForTests()
	jest.restoreAllMocks()
})

const screens: [string, () => ReactElement][] = [
	['JoinOperationScreen', () => <JoinOperationScreen joinLinkId="link-1" onDone={jest.fn()} />],
	[
		'JoinCreateAccountScreen',
		() => <JoinCreateAccountScreen joinLinkId="link-1" onAbandon={jest.fn()} />,
	],
]

async function render(screen: () => ReactElement) {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { gcTime: 0, retry: false }, mutations: { gcTime: 0 } },
	})
	activeQueryClient = queryClient
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			<I18nextProvider i18n={i18n}>
				<QueryClientProvider client={queryClient}>{screen()}</QueryClientProvider>
			</I18nextProvider>,
		)
	})
	await act(async () => {
		await Promise.resolve()
	})
	activeRenderer = renderer
	return renderer
}

function texts(renderer: TestRenderer.ReactTestRenderer) {
	return renderer.root
		.findAllByType(Text)
		.map((node) => node.props.children)
		.filter((child): child is string => typeof child === 'string')
}

function reportAbuseLink(renderer: TestRenderer.ReactTestRenderer) {
	return renderer.root
		.findAllByType(TouchableOpacity)
		.find((el) =>
			el.findAllByType(Text).some((node) => node.props.children === 'Signaler un usage abusif'),
		)
}

describe.each(screens)('%s, who invites', (_name, screen) => {
	it('names the inviting Organization, then the Operation as a heading', async () => {
		const renderer = await render(screen)
		const all = texts(renderer)
		expect(all).toContain('Association du Val vous invite à rejoindre')
		const heading = renderer.root
			.findAllByType(Text)
			.find((node) => node.props.children === 'Reconnaissance du dimanche')
		expect(heading?.props.accessibilityRole).toBe('header')
		// Organization, Operation, then the blocks, in reading order.
		expect(all.indexOf('Association du Val vous invite à rejoindre')).toBeLessThan(
			all.indexOf('Votre position est partagée'),
		)
	})

	it('shows initials without a logo, and the logo when there is one', async () => {
		const withoutLogo = await render(screen)
		expect(withoutLogo.root.findAllByType(Image)).toHaveLength(0)
		expect(texts(withoutLogo)).toContain('AV')
		await act(async () => withoutLogo.unmount())

		mockLink = { ...baseLink, organizationLogoUrl: 'https://cdn.example/val.png' }
		const withLogo = await render(screen)
		const logos = withLogo.root.findAllByType(Image)
		expect(logos.map((image) => image.props.source.uri)).toContain('https://cdn.example/val.png')
	})

	it('falls back to the owning Organization when the link has none', async () => {
		mockLink = {
			...baseLink,
			role: 'OBSERVER',
			organizationName: null,
			owningOrganizationName: 'Club Alpin',
		}
		const renderer = await render(screen)
		expect(texts(renderer)).toContain('Club Alpin vous invite à rejoindre')
	})

	it('says the position is shared and a break is possible, except for an Observer', async () => {
		const member = await render(screen)
		expect(texts(member)).toEqual(
			expect.arrayContaining(['Votre position est partagée', 'Vous pouvez faire une pause']),
		)
		await act(async () => member.unmount())

		mockLink = { ...baseLink, role: 'OBSERVER' }
		const observer = await render(screen)
		expect(texts(observer)).not.toContain('Votre position est partagée')
		expect(texts(observer)).not.toContain('Vous pouvez faire une pause')
	})

	it('shows the 24-hour limit and the abuse report only on a trial', async () => {
		const notTrial = await render(screen)
		expect(texts(notTrial)).not.toContain('Opération de 24 heures maximum')
		expect(reportAbuseLink(notTrial)).toBeUndefined()
		await act(async () => notTrial.unmount())

		mockLink = { ...baseLink, trial: true }
		const trial = await render(screen)
		expect(texts(trial)).toContain('Opération de 24 heures maximum')
		const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
		await act(async () => reportAbuseLink(trial)?.props.onPress())
		expect(openURL).toHaveBeenCalledWith(
			'mailto:hello@faufil.org?subject=Signaler%20un%20usage%20abusif&body=Op%C3%A9ration%20%3A%20op-42',
		)
	})

	it('treats a server that sends no `trial` as not a trial', async () => {
		mockLink = { ...baseLink, trial: undefined }
		const renderer = await render(screen)
		expect(texts(renderer)).not.toContain('Opération de 24 heures maximum')
	})

	it('still shows who invites and what is shared offline', async () => {
		recordTransport(false)
		const renderer = await render(screen)
		expect(texts(renderer)).toEqual(
			expect.arrayContaining([
				'Association du Val vous invite à rejoindre',
				'Votre position est partagée',
			]),
		)
	})
})
