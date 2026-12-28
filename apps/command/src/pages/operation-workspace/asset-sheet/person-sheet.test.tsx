import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ICON_COMPONENTS } from '@/components/icon-components'

import type { AssetRowItemProps } from '../asset-row-item'
import type { AssetRow } from '../dialogs'
import { PersonSheet, readCrews } from './person-sheet'

// The server's answer to `assetSheet.getPerson`, dates as ISO strings (no transformer).
const PERSON = {
	userId: 'user-1',
	name: 'Marion Peyre',
	role: 'MEMBER',
	lastPosition: { capturedAt: '2026-12-25T14:41:00.000Z', accuracy: 6, batteryLevel: 77 },
	assets: [
		{
			assetId: 'asset-1',
			assetName: 'Binôme Laval',
			startedAt: '2026-12-25T10:06:00.000Z',
			endedAt: null,
		},
	],
	email: null,
	batteryHistory: null,
}

const server = vi.hoisted(() => ({ getPerson: (): Promise<unknown> => Promise.resolve(null) }))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		assetSheet: {
			getPerson: {
				queryOptions: (input: unknown) => ({
					queryKey: ['assetSheet.getPerson', input],
					queryFn: () => server.getPerson(),
					retry: false,
				}),
			},
		},
	}),
}))
const workspace = vi.hoisted(() => ({ current: {} as Record<string, unknown> }))
vi.mock('../workspace-context', () => ({ useOperationWorkspace: () => workspace.current }))

const MOYEN = { id: 'asset-1', name: 'Binôme Laval', assetTypeId: 'type-1' } as AssetRow
const ROW_PROPS = {
	asset: { row: MOYEN, assetTypes: [{ id: 'type-1', icon: 'Footprints' }] },
	handlers: { onViewDebugPositions: () => undefined },
} as unknown as AssetRowItemProps
const MEMBER = { userId: 'user-1', userImage: 'https://example.org/marion.jpg' }

function renderSheet() {
	const onOpenAsset = vi.fn()
	const onLeave = vi.fn()
	const queryClient = new QueryClient()
	render(
		<QueryClientProvider client={queryClient}>
			<PersonSheet
				operationId="op-1"
				userId="user-1"
				rowProps={ROW_PROPS}
				assets={[MOYEN]}
				onOpenAsset={onOpenAsset}
				onLeave={onLeave}
				changeAsset={null}
			/>
		</QueryClientProvider>,
	)
	return { onOpenAsset, onLeave }
}

beforeEach(() => {
	server.getPerson = () => Promise.resolve(PERSON)
	workspace.current = { members: [MEMBER] }
})

describe('PersonSheet', () => {
	it('shows the person, with « ← » named after the Moyen it came from', async () => {
		const user = userEvent.setup()
		const { onOpenAsset, onLeave } = renderSheet()
		expect(await screen.findByRole('heading', { name: 'Marion Peyre' })).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'Binôme Laval' }))
		expect(onOpenAsset).toHaveBeenCalledWith('asset-1')
		expect(onLeave).not.toHaveBeenCalled()
	})

	it('sends back to the Moyen once the person is no longer in the Operation', async () => {
		workspace.current = { members: [] }
		const { onLeave } = renderSheet()
		await waitFor(() => expect(onLeave).toHaveBeenCalled())
	})

	it('sends back to the Moyen when the server no longer knows the person', async () => {
		server.getPerson = () => Promise.reject(new Error('NOT_FOUND'))
		const { onLeave } = renderSheet()
		await waitFor(() => expect(onLeave).toHaveBeenCalled())
	})
})

describe('readCrews', () => {
	it("gives each Moyen its type's icon, and no link once Pilotage no longer shows it", () => {
		const onOpen = vi.fn()
		const crews = readCrews(
			{
				...PERSON,
				assets: [
					...PERSON.assets,
					{
						assetId: 'gone',
						assetName: 'Moyen temporaire',
						startedAt: '2026-12-25T09:32:00.000Z',
						endedAt: '2026-12-25T10:06:00.000Z',
					},
				],
			} as never,
			[MOYEN],
			ROW_PROPS.asset.assetTypes,
			onOpen,
		)
		expect(crews?.[0]?.icon).toBe(ICON_COMPONENTS.Footprints)
		expect(crews?.[1]?.endedAt).toEqual(new Date('2026-12-25T10:06:00.000Z'))
		expect(crews?.[1]?.onOpen).toBeNull()
		crews?.[0]?.onOpen?.()
		expect(onOpen).toHaveBeenCalledWith('asset-1')
	})

	it('is null for an Observateur, to whom the server sends no Moyens', () => {
		expect(readCrews({ ...PERSON, assets: null } as never, [MOYEN], [], vi.fn())).toBeNull()
	})
})
