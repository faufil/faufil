import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { PageTitle } from '@/components/page-title'

import {
	composeDocumentTitle,
	useDocumentTitleWriter,
	useHasPageLabel,
	useTitleContext,
} from './document-title'

function Shell({ name, unread, page }: { name?: string; unread?: number; page?: string }) {
	useDocumentTitleWriter('Faufil Coordination')
	useTitleContext(name, unread)
	const hasPageTitle = useHasPageLabel()
	return (
		<>
			<span data-testid="has-page-title">{String(hasPageTitle)}</span>
			{page && <PageTitle title={page} />}
		</>
	)
}

// The browser tab names the page, then where it is.
describe('document title', () => {
	it('puts the page before its Operation, and the unread count first', () => {
		expect(composeDocumentTitle({ page: 'SOS et solo', context: { name: 'Veille' } }, 'X')).toBe(
			'SOS et solo · Veille',
		)
		expect(composeDocumentTitle({ context: { name: 'Veille', unread: 3 } }, 'X')).toBe('(3) Veille')
		expect(composeDocumentTitle({ page: 'Mon compte' }, 'X')).toBe('Mon compte')
		expect(composeDocumentTitle({}, 'Faufil Coordination')).toBe('Faufil Coordination')
	})

	it('follows the page in view and keeps the unread count', () => {
		const { rerender, getByTestId, unmount } = render(
			<Shell name="Veille du massif" unread={2} page="SOS et solo" />,
		)
		expect(document.title).toBe('(2) SOS et solo · Veille du massif')
		expect(getByTestId('has-page-title').textContent).toBe('true')

		rerender(<Shell name="Veille du massif" unread={3} page="Général" />)
		expect(document.title).toBe('(3) Général · Veille du massif')

		rerender(<Shell name="Veille du massif" unread={0} />)
		expect(document.title).toBe('Veille du massif')
		expect(getByTestId('has-page-title').textContent).toBe('false')
		unmount()
	})

	it('falls back to the app name outside any page', () => {
		const { unmount } = render(<Shell />)
		expect(document.title).toBe('Faufil Coordination')
		unmount()
	})

	it('puts the app name back when the shell leaves, for the login page after a sign-out', () => {
		const { unmount } = render(<Shell page="Mon compte" />)
		expect(document.title).toBe('Mon compte')
		unmount()
		expect(document.title).toBe('Faufil Coordination')
	})
})
