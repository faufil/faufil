import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { FormField } from './form-field'

// A field's error and hint are read with the field, without each form wiring it.
describe('FormField', () => {
	it('links the error to its field and marks the field invalid', () => {
		render(
			<FormField id="name" label="Nom" error="Le nom est requis.">
				<input id="name" />
			</FormField>,
		)
		const field = screen.getByRole('textbox', { name: 'Nom' })
		expect(field.getAttribute('aria-invalid')).toBe('true')
		expect(field.getAttribute('aria-describedby')).toBe('name-error')
		expect(screen.getByText('Le nom est requis.').id).toBe('name-error')
	})

	it('links the hint when there is no error, and keeps what the field already names', () => {
		render(
			<FormField id="tag" label="Sigle" description="Trois lettres.">
				<input id="tag" aria-describedby="tag-count" />
			</FormField>,
		)
		const field = screen.getByRole('textbox', { name: 'Sigle' })
		expect(field.getAttribute('aria-invalid')).toBeNull()
		expect(field.getAttribute('aria-describedby')).toBe('tag-count tag-description')
	})

	it('does not name the error twice when the field already points to it', () => {
		render(
			<FormField id="mail" label="E-mail" error="Adresse invalide.">
				<input id="mail" aria-describedby="mail-error" />
			</FormField>,
		)
		expect(screen.getByRole('textbox').getAttribute('aria-describedby')).toBe('mail-error')
	})

	it('leaves a child that is not the field alone', () => {
		render(
			<FormField id="fill" label="Remplissage" error="Couleur invalide.">
				<div data-testid="wrapper">
					<input id="fill" />
				</div>
			</FormField>,
		)
		expect(screen.getByTestId('wrapper').getAttribute('aria-describedby')).toBeNull()
	})
})
