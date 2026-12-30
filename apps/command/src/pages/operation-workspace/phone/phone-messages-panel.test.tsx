import { createI18nInstance } from '@faufil/i18n'
import {
	Outlet,
	RouterProvider,
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
	useLocation,
} from '@tanstack/react-router'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ThreadTarget } from '../messages-panel-helpers'
import type { MessagesPanelProps, OpenThread } from '../use-messages-panel'
import { PhoneMessagesPanel } from './phone-messages-panel'
import { messagesSearchSchema } from './phone-thread-search'

// The Messages tab on a phone, real router: the open fil is in the address,
// the back button closes it, nothing opens on arrival, and Entrée goes to the line.

const ASSET_ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7'
const fil: ThreadTarget = {
	targetType: 'asset',
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: ASSET_ID,
}
const thread = {
	...fil,
	label: 'Binôme Laval',
	unreadCount: 1,
	lastMessage: null,
}

let open: OpenThread | null = null
const send = vi.fn()
const onCenterOnAsset = vi.fn()

vi.mock('../use-messages-panel', () => ({
	useMessagesPanel: (props: MessagesPanelProps, openThread: OpenThread) => {
		open = openThread
		return {
			threads: [thread],
			positionByAssetId: new Map(),
			threadQuery: '',
			setThreadQuery: () => {},
			inThreadQuery: '',
			setInThreadQuery: () => {},
			messages: [],
			inThreadFiltered: [],
			messageById: new Map(),
			composerRef: { current: null },
			sending: {
				composer: {
					threadDraft: {
						text: 'Bien reçu',
						setText: () => {},
						urgent: false,
						files: [],
						refused: [],
					},
					send,
					cancelReply: () => {},
				},
				pendingSends: [],
			},
			isSending: false,
			selectedUnreadCount: 0,
			lockedReason: null,
			canShowReceipts: false,
			onShowOnMap: () => {},
			selectedLabel: openThread.selected ? 'Binôme Laval' : '',
			pendingForSelected: [],
			onCenterOnMap: () => props.onCenterOnAsset(ASSET_ID),
			invalidateAfterMessage: () => {},
		}
	},
}))
vi.mock('../asset-look', () => ({
	AssetLooksProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
	useAssetLook: () => null,
}))
vi.mock('../messages-transcript', () => ({ MessagesTranscript: () => <div role="log" /> }))
vi.mock('../message-files-provider', () => ({
	MessageFilesProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	await i18n.changeLanguage('fr')
})
beforeEach(() => {
	open = null
	send.mockReset()
	onCenterOnAsset.mockReset()
})

function Where() {
	const href = useLocation({ select: (l) => l.href })
	return <output data-testid="href">{href}</output>
}

function renderAt(path: string) {
	const props: MessagesPanelProps = {
		operationId: 'op-1',
		teams: [],
		assets: [],
		myMessageIdentity: null,
		currentUserId: 'me',
		drafts: { drafts: {} } as MessagesPanelProps['drafts'],
		pendingThread: null,
		onConsumePendingThread: () => {},
		onCenterOnAsset,
	}
	const rootRoute = createRootRoute({
		component: () => (
			<>
				<Outlet />
				<Where />
			</>
		),
	})
	const equipes = createRoute({
		getParentRoute: () => rootRoute,
		path: '/operations/$operationId/equipes',
		component: () => <p>Pilotage</p>,
	})
	const messages = createRoute({
		getParentRoute: () => rootRoute,
		path: '/operations/$operationId/messages',
		validateSearch: messagesSearchSchema,
		component: () => <PhoneMessagesPanel {...props} />,
	})
	const history = createMemoryHistory({ initialEntries: [path] })
	const router = createRouter({ routeTree: rootRoute.addChildren([equipes, messages]), history })
	render(
		<I18nextProvider i18n={i18n}>
			<RouterProvider router={router} />
		</I18nextProvider>,
	)
	return router
}

describe('PhoneMessagesPanel', () => {
	it('opens no fil on arrival', async () => {
		renderAt('/operations/op-1/messages')
		expect(await screen.findByRole('heading', { name: 'Messages' })).toBeTruthy()
		expect(open?.openFirstOnArrival).toBe(false)
		expect(open?.selected).toBeNull()
		expect(screen.queryByRole('region', { name: 'Binôme Laval' })).toBeNull()
	})

	it('opens a fil over the list, and the back button brings the list back', async () => {
		renderAt('/operations/op-1/messages')
		fireEvent.click(await screen.findByRole('button', { name: /Binôme Laval/ }))
		expect(await screen.findByRole('region', { name: 'Binôme Laval' })).toBeTruthy()
		expect(screen.getByTestId('href').textContent).toContain(`fil=asset.${ASSET_ID}`)
		expect(open?.selected).toEqual(fil)

		fireEvent.click(screen.getByRole('button', { name: 'Retour' }))
		await screen.findByRole('heading', { name: 'Messages' })
		await act(async () => {})
		expect(screen.queryByRole('region', { name: 'Binôme Laval' })).toBeNull()
		expect(screen.getByTestId('href').textContent).not.toContain('fil=')
	})

	it('closes a fil opened from a link by replacing the address', async () => {
		renderAt(`/operations/op-1/messages?fil=asset.${ASSET_ID}`)
		fireEvent.click(await screen.findByRole('button', { name: 'Retour' }))
		await act(async () => {})
		expect(screen.queryByRole('region', { name: 'Binôme Laval' })).toBeNull()
	})

	it('replaces the address for a fil another tab asked for, so back returns to that tab', async () => {
		const router = renderAt('/operations/op-1/equipes')
		await act(() =>
			router.navigate({ to: '/operations/$operationId/messages', params: { operationId: 'op-1' } }),
		)
		act(() => open?.setSelected(fil))
		expect(await screen.findByRole('region', { name: 'Binôme Laval' })).toBeTruthy()
		await act(async () => router.history.back())
		expect(await screen.findByText('Pilotage')).toBeTruthy()
	})

	it('goes to the line on Entrée: only the button sends', async () => {
		renderAt(`/operations/op-1/messages?fil=asset.${ASSET_ID}`)
		const field = await screen.findByRole('combobox')
		fireEvent.keyDown(field, { key: 'Enter' })
		expect(send).not.toHaveBeenCalled()
		fireEvent.click(screen.getByRole('button', { name: /Envoyer/ }))
		expect(send).toHaveBeenCalledOnce()
	})

	it('shows the Moyen on the map from « Carte », behind Pilotage', async () => {
		renderAt(`/operations/op-1/messages?fil=asset.${ASSET_ID}`)
		fireEvent.click(await screen.findByRole('button', { name: /Carte/ }))
		expect(await screen.findByText('Pilotage')).toBeTruthy()
		expect(onCenterOnAsset).toHaveBeenCalledWith(ASSET_ID)
		expect(screen.getByTestId('href').textContent).not.toContain('fil=')
	})
})
