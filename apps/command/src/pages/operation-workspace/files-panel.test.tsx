import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { MessageFileRow } from './files-tab-helpers'

// The Fichiers tab. The query is stubbed: locked here is what the operator sees, what
// each control is called for assistive tech, and that a change on another workstation refetches.
let pages: Array<{ files: MessageFileRow[]; totals: unknown; nextCursor: null }> = []
const invalidateQueries = vi.fn()
let onRealtime: ((event: { type: string }) => void) | undefined

vi.mock('@tanstack/react-query', () => ({
	useInfiniteQuery: () => ({
		data: { pages },
		isSuccess: true,
		hasNextPage: false,
		isFetchingNextPage: false,
		fetchNextPage: vi.fn(),
	}),
	useMutation: () => ({ mutate: vi.fn(), reset: vi.fn(), isPending: false, error: null }),
	useQueryClient: () => ({ invalidateQueries }),
}))
vi.mock('@trpc/tanstack-react-query', () => ({
	useSubscription: (options: { onData: (event: { type: string }) => void }) => {
		onRealtime = options.onData
	},
}))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		message: {
			files: { infiniteQueryOptions: () => ({}), pathKey: () => [['message', 'files']] },
			removeAttachment: { mutationOptions: () => ({}) },
		},
		realtime: {
			subscribe: {
				subscriptionOptions: (_input: unknown, options: unknown) => options,
			},
		},
	}),
}))

const { I18nextProvider } = await import('react-i18next')
const { FilesPanel } = await import('./files-panel')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const TODAY = new Date()

function file(overrides: Partial<MessageFileRow>): MessageFileRow {
	return {
		id: crypto.randomUUID(),
		messageId: crypto.randomUUID(),
		mimeType: 'image/webp',
		size: 1000,
		name: 'pont.jpg',
		width: 640,
		height: 480,
		sentAt: TODAY.toISOString(),
		messageText: '',
		authorName: 'Marie',
		authorAssetId: null,
		authorAssetName: 'Twingo',
		fromCoordination: false,
		targetType: 'operation',
		targetOrganizationId: null,
		targetTeamId: null,
		targetAssetId: null,
		threadLabel: null,
		...overrides,
	} as MessageFileRow
}

const totals = (image: number, document: number) => ({
	all: { count: image + document, size: 9_000_000 },
	image: { count: image, size: 7_000_000 },
	document: { count: document, size: 2_000_000 },
})

function renderPanel(props: { canRemove?: boolean } = {}) {
	const onSearchChange = vi.fn()
	const onOpenMessage = vi.fn()
	render(
		<I18nextProvider i18n={i18n}>
			<FilesPanel
				operationId="op-1"
				assets={[]}
				search={{}}
				onSearchChange={onSearchChange}
				canRemove={props.canRemove ?? false}
				onOpenMessage={onOpenMessage}
			/>
		</I18nextProvider>,
	)
	return { onSearchChange, onOpenMessage }
}

beforeEach(() => {
	invalidateQueries.mockClear()
	onRealtime = undefined
})

describe('FilesPanel', () => {
	it('lists the day, a PDF row and a photo, each named for the screen reader', () => {
		const pdf = file({
			mimeType: 'application/pdf',
			name: 'Plan.pdf',
			fromCoordination: true,
			authorAssetName: null,
		})
		pages = [{ files: [pdf, file({})], totals: totals(1, 1), nextCursor: null }]
		renderPanel()

		expect(screen.getByRole('heading', { name: "Aujourd'hui" })).toBeTruthy()
		expect(screen.getByText('Plan.pdf')).toBeTruthy()
		expect(screen.getByText(/PDF · .* · Coordination, Marie ·/)).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Ouvrir pont.jpg' })).toBeTruthy()
		expect(screen.getByRole('link', { name: 'Télécharger Plan.pdf' })).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Voir le message de pont.jpg' })).toBeTruthy()
		expect(screen.getByText('Twingo')).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Tous 2', pressed: true })).toBeTruthy()
		expect(screen.getByText('2 fichiers')).toBeTruthy()
	})

	it('offers « Retirer » to an Admin only', () => {
		pages = [{ files: [file({})], totals: totals(1, 0), nextCursor: null }]
		renderPanel({ canRemove: false })
		expect(screen.queryByRole('button', { name: 'Retirer pont.jpg' })).toBeNull()
	})

	it('an Admin gets « Retirer »', () => {
		pages = [{ files: [file({})], totals: totals(1, 0), nextCursor: null }]
		renderPanel({ canRemove: true })
		expect(screen.getByRole('button', { name: 'Retirer pont.jpg' })).toBeTruthy()
	})

	it('« Voir le message » opens its fil on that Message', () => {
		const photo = file({ targetType: 'team', targetTeamId: 'team-1' })
		pages = [{ files: [photo], totals: totals(1, 0), nextCursor: null }]
		const { onOpenMessage } = renderPanel()
		fireEvent.click(screen.getByRole('button', { name: 'Voir le message de pont.jpg' }))
		expect(onOpenMessage).toHaveBeenCalledWith(
			{
				targetType: 'team',
				targetOrganizationId: null,
				targetTeamId: 'team-1',
				targetAssetId: null,
			},
			photo.messageId,
		)
	})

	it('a chip writes its filter into the address', () => {
		pages = [{ files: [file({})], totals: totals(1, 0), nextCursor: null }]
		const { onSearchChange } = renderPanel()
		fireEvent.click(screen.getByRole('button', { name: 'Photos 1' }))
		expect(onSearchChange).toHaveBeenCalledWith({ files: 'image' })
	})

	it('says when there is nothing', () => {
		pages = [{ files: [], totals: totals(0, 0), nextCursor: null }]
		renderPanel()
		expect(screen.getByText('Aucun fichier')).toBeTruthy()
		expect(screen.getByText('Les photos et PDF des Messages arrivent ici.')).toBeTruthy()
	})

	it.each(['message.created', 'message.attachmentRemoved'])(
		'refetches on %s from another workstation, without a reload',
		(type) => {
			pages = [{ files: [], totals: totals(0, 0), nextCursor: null }]
			renderPanel()
			onRealtime?.({ type })
			expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: [['message', 'files']] })
		},
	)

	it('ignores other realtime events', () => {
		pages = [{ files: [], totals: totals(0, 0), nextCursor: null }]
		renderPanel()
		onRealtime?.({ type: 'position.updated' })
		expect(invalidateQueries).not.toHaveBeenCalled()
	})
})
