import { useState } from 'react'
import type { UseFormRegisterReturn } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { FormField } from '@/components/form-field'
import { Input } from '@/components/ui/input'
import { isNameTaken } from '@/lib/type-names'

export type NamedRows = readonly { id: string; name: string }[] | undefined

// The name of a Type or Template, with a warning (not a refusal) when another
// row of the same catalog already carries it. `ownId` leaves the row being renamed
// out. Only what is typed is checked: a name already shared in the catalog says
// nothing until someone changes it.
export function TypeNameField({
	id,
	label,
	error,
	registration,
	rows,
	ownId,
}: {
	id: string
	label: string
	error: string | undefined
	registration: UseFormRegisterReturn<string>
	rows: NamedRows
	ownId?: string
}) {
	const { t } = useTranslation()
	const [typed, setTyped] = useState<string>()
	const taken = !error && isNameTaken(typed, rows, ownId)
	return (
		<FormField
			id={id}
			label={label}
			error={error}
			description={
				taken && (
					<span id={`${id}-taken`} className="text-amber-800 dark:text-amber-300">
						{t('typeNames.taken')}
					</span>
				)
			}
		>
			<Input
				id={id}
				aria-describedby={taken ? `${id}-taken` : undefined}
				{...registration}
				onChange={(event) => {
					setTyped(event.target.value)
					return registration.onChange(event)
				}}
			/>
		</FormField>
	)
}
