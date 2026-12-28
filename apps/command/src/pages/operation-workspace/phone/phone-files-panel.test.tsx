import { createI18nInstance } from '@faufil/i18n'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { MessageFileRow } from '../files-tab-helpers'

// The Fichiers tab on a phone: the photos on two columns, the filters on one
// line, and each file's « ⋯ » with Télécharger, Voir le message and, for an Admin, Retirer.
let pages: Array<{ files: MessageFileRow[]; totals: unknown; nextCursor: null }> = []
const invalidateQueries = vi.fn()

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
	useSubscription: () => undefined,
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
const { PhoneFilesPanel } = await import('./phone-files-panel')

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
			<PhoneFilesPanel
				operationId="op-1"
				assets={[{ id: 'a1', name: 'Twingo' } as never]}
				search={{}}
				onSearchChange={onSearchChange}
				canRemove={props.canRemove ?? false}
				onOpenMessage={onOpenMessage}
			/>
		</I18nextProvider>,
	)
	return { onSearchChange, onOpenMessage }
}

beforeEach(() => invalidateQueries.mockClear())

describe('PhoneFilesPanel', () => {
	it('lays the photos on two columns and the filters on one scrolling line', () => {
		pages = [
			{ files: [file({}), file({ name: 'gue.jpg' })], totals: totals(2, 0), nextCursor: null },
		]
		renderPanel()

		const photo = screen.getByRole('button', { name: 'Ouvrir pont.jpg' })
		expect(photo.closest('ul')?.className).toContain('grid-cols-2')
		const filters = screen.getByTestId('phone-files-filters')
		expect(filters.className).toContain('overflow-x-auto')
		expect(within(filters).getByRole('button', { name: 'Photos 2' })).toBeTruthy()
		expect(within(filters).getByRole('combobox', { name: 'Filtrer par Moyen' })).toBeTruthy()
	})

	it('downloads a document and shows its message from its menu', async () => {
		const pdf = file({ mimeType: 'application/pdf', name: 'Plan.pdf' })
		pages = [{ files: [pdf], totals: totals(0, 1), nextCursor: null }]
		const { onOpenMessage } = renderPanel()

		expect(screen.getByText(/PDF · .* · Twingo ·/)).toBeTruthy()
		await userEvent.click(screen.getByRole('button', { name: 'Actions pour « Plan.pdf »' }))
		const download = screen.getByRole('menuitem', { name: 'Télécharger' })
		expect(download.getAttribute('href')).toContain(pdf.id)
		expect(screen.queryByRole('menuitem', { name: 'Retirer' })).toBeNull()
		await userEvent.click(screen.getByRole('menuitem', { name: 'Voir le message' }))
		expect(onOpenMessage).toHaveBeenCalledWith(expect.anything(), pdf.messageId)
	})

	it('gives an Admin « Retirer »', async () => {
		pages = [{ files: [file({})], totals: totals(1, 0), nextCursor: null }]
		renderPanel({ canRemove: true })

		await userEvent.click(screen.getByRole('button', { name: 'Actions pour « pont.jpg »' }))
		expect(screen.getByRole('menuitem', { name: 'Retirer' })).toBeTruthy()
	})

	it('a chip writes its filter into the address', async () => {
		pages = [{ files: [file({})], totals: totals(1, 0), nextCursor: null }]
		const { onSearchChange } = renderPanel()
		await userEvent.click(screen.getByRole('button', { name: 'Documents 0' }))
		expect(onSearchChange).toHaveBeenCalledWith({ files: 'document' })
	})
})
