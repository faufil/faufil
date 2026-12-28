import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { OrganizationAvatar } from './organization-avatar'

function lines(container: HTMLElement) {
	return Array.from(container.querySelectorAll('[data-sigle-line]')).map((line) => line.textContent)
}

describe('OrganizationAvatar', () => {
	it('splits a sigle of four letters or more into two whole lines in the small badge', () => {
		expect(lines(render(<OrganizationAvatar tag="APMD" size="sm" />).container)).toEqual([
			'AP',
			'MD',
		])
		expect(lines(render(<OrganizationAvatar tag="PDVSUD" size="sm" />).container)).toEqual([
			'PDV',
			'SUD',
		])
		expect(lines(render(<OrganizationAvatar tag="ADPCV" size="sm" />).container)).toEqual([
			'ADP',
			'CV',
		])
	})

	it('keeps a short sigle on one line in the small badge', () => {
		expect(lines(render(<OrganizationAvatar tag="SDV" size="sm" />).container)).toEqual(['SDV'])
	})

	it('sizes the badge from its size, 24, 32 or 44 px', () => {
		const box = (size?: 'sm' | 'md' | 'lg') =>
			render(<OrganizationAvatar tag="SDV" size={size} />).container.firstElementChild
		expect(box('sm')?.classList.contains('size-6')).toBe(true)
		expect(box()?.classList.contains('size-8')).toBe(true)
		expect(box('lg')?.classList.contains('size-11')).toBe(true)
		expect(box('sm')?.classList.contains('rounded-md')).toBe(true)
		expect(box('sm')?.classList.contains('rounded-lg')).toBe(false)
	})

	it('shows the logo unchanged when there is one', () => {
		const { container } = render(
			<OrganizationAvatar tag="APMD" logoUrl="https://example.test/logo.png" size="sm" />,
		)
		const img = container.querySelector('img')
		expect(img?.getAttribute('src')).toBe('https://example.test/logo.png')
		expect(img?.classList.contains('size-6')).toBe(true)
		expect(lines(container)).toEqual([])
	})
})
