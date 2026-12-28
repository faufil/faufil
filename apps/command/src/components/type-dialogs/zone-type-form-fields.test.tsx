import type { ZoneKind } from '@faufil/domain'
import { fireEvent, render, screen } from '@testing-library/react'
import { useForm } from 'react-hook-form'
import { describe, expect, it, vi } from 'vitest'

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))

const { ZoneTypeFormFields } = await import('./zone-type-form-fields')

const rows = [
	{ id: 'zt-1', name: 'Interdite' },
	{ id: 'zt-2', name: 'Secteur' },
]

function Form({ saved }: { saved?: { id: string; defaultKind: ZoneKind } }) {
	const { register } = useForm({
		defaultValues: {
			name: saved ? 'Interdite' : '',
			defaultKind: saved?.defaultKind ?? 'information',
		},
	})
	return (
		<ZoneTypeFormFields
			idPrefix="zt"
			register={register as never}
			nameError={undefined}
			rows={rows}
			saved={saved}
			fillColor={null}
			onFillColorChange={() => {}}
		/>
	)
}

// The Zone Type form of the Operation and Organization dialogs.
describe('ZoneTypeFormFields', () => {
	it('warns, without refusing, when the name typed is another Type’s', () => {
		render(<Form />)
		fireEvent.change(screen.getByLabelText('zoneTypes.name'), { target: { value: 'secteur ' } })
		expect(screen.getByText('typeNames.taken')).toBeDefined()
		fireEvent.change(screen.getByLabelText('zoneTypes.name'), { target: { value: 'Sans réseau' } })
		expect(screen.queryByText('typeNames.taken')).toBeNull()
	})

	it('does not warn when a Type keeps its own name', () => {
		render(<Form saved={{ id: 'zt-1', defaultKind: 'interdite' }} />)
		fireEvent.change(screen.getByLabelText('zoneTypes.name'), { target: { value: 'Interdite' } })
		expect(screen.queryByText('typeNames.taken')).toBeNull()
	})

	it('says drawn Zones keep their effect once an edit changes it, and not when set back', () => {
		render(<Form saved={{ id: 'zt-1', defaultKind: 'interdite' }} />)
		expect(screen.getByLabelText(/^zoneTypes\.routeEffect\.interdite/)).toHaveProperty(
			'checked',
			true,
		)
		fireEvent.click(screen.getByLabelText(/^zoneTypes\.routeEffect\.information/))
		expect(screen.getByText('zoneTypes.routeEffect.drawnZonesKeep')).toBeDefined()
		fireEvent.click(screen.getByLabelText(/^zoneTypes\.routeEffect\.interdite/))
		expect(screen.queryByText('zoneTypes.routeEffect.drawnZonesKeep')).toBeNull()
	})

	it('says nothing about drawn Zones when creating a Type', () => {
		render(<Form />)
		fireEvent.click(screen.getByLabelText(/^zoneTypes\.routeEffect\.interdite/))
		expect(screen.queryByText('zoneTypes.routeEffect.drawnZonesKeep')).toBeNull()
	})
})
